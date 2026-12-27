// The MF Analysis view-model (section 5; parity rows U-30, E-63; slides C-18 and C-19): engine/mf-analysis.ts's result in
// the live page's formats and words (renderMFAnalysis for the screen, the "mfanalysis" slides of 08_exporters.js for the
// deck). The screen, C-18 and C-19 print what this gives; nothing else formats an MF Analysis figure.
//
// Differences from the live page (each in the W-181 report): the
// age-gate line and the slide titles use a colon where the live page wrote an em dash (D-029); the deck's own name matcher
// and universe of the live page are not kept: the slides print the screen's figures (E-63 "screen equals deck"); the slides
// carry the age-gate line the live deck counted but never printed (KI-053); the benchmark rows of the slide drop the
// live box glyph; the colour legend is the footnote's words; the slide footnote's date range reads "to" for the live en dash
// (the deck's text check refuses dashes in text).

import type { DisplayUnit, Review } from '../model/review.ts';
import { formatDay } from '../engine/dates.ts';
import { mfAnalysis, isN, better, sameAsPrinted, peersOf, type MfaInput, type MfaResult, type MfaFund, type MfaCategory, type Paragraph, type RiskMetric, type Universe } from '../engine/mf-analysis.ts';

export const MFA_TITLE = 'MF Analysis';
export const NO_EQUITY_MF = 'No Equity Mutual Fund rows found.';
export const NO_EQUITY_MF_CRITERIA = 'Criteria: Asset = Equity · Product = Mutual Fund/MF · Non-equity categories excluded.';
export const NO_RISK = 'The risk ratios (MF_RISK) are not in this page, so every ratio and rolling return is a dash.';
export const COLS = ['Fund Name', 'CMV', 'Wt %', 'Beta', 'SD (Ann.)', 'Alpha', 'Sortino', 'Sharpe', 'Corr.', 'Info Ratio', 'Down Cap.', '3Y Rolling', 'Rationale'] as const;
export const SLIDE_COLS = ['Fund / Average / Benchmark', 'CMV', 'Wt% in category', 'Beta', 'SD (Ann.)', 'Alpha', 'Sortino', 'Sharpe', 'Down Cap.', '3Y Roll.'] as const;
/** CR-0036: what the colours mean, metric by metric: the sentence says which way is better, as the cells are coloured. */
export const LEGEND = 'Green: better than the average of the category\'s active funds. Red: worse. For Beta, SD and Down Capture lower is better. Not coloured: a figure that prints the same as the average, and an index fund or ETF, which is read against its own index.';
/** Printed for a ratio of a benchmark that the risk data does not hold: never another index's figure. */
export const NO_BM = 'NA';
export const NO_BM_NOTE = 'NA: the risk data holds no such figure for this benchmark.';
/** C-19: fund rows per slide (the live deck's PER). */
export const FUNDS_PER_SLIDE = 10;

const DASH = '—';
/** The most bars slide C-18 draws (its text-box budget). */
export const C18_BARS = 25;
/** model.unit of the live page (07_engine.js mkUnit). */
export function unitOf(u: DisplayUnit) {
  const L = u === 'lakh';
  const scale = L ? 100 : 1;
  const sfx = L ? 'L' : 'Cr';
  return {
    scale, short: L ? 'Lakh' : 'Cr',
    lab: L ? 'Lakhs' : 'Cr.', cap: L ? '₹ Lakh' : '₹ Crore',
    t: (cr: number | null): string => (cr === null || Number.isNaN(cr) ? DASH : (Math.round(cr * scale * 100) / 100).toFixed(2)),
    m: (cr: number | null): string => {
      if (cr === null || Number.isNaN(cr)) return DASH;
      const r = Math.round(cr * scale * 100) / 100;
      return `${r < 0 ? '-₹' : '₹'}${Math.abs(r).toFixed(2)} ${sfx}`;
    },
  };
}
const fv = (v: unknown): string => (isN(v) ? Number(v).toFixed(2) : DASH);
const pv = (v: unknown): string => (isN(v) ? `${(Number(v) * 100).toFixed(2)}%` : DASH);

export type Tone = 'g' | 'r' | null;
export type Cell = { text: string; tone: Tone; title?: string };
export type FundRowVM = { name: string; cells: Cell[]; fund: MfaFund; key: string };
export type CategoryVM = {
  title: string;
  sub: string;
  universe: { label: string; count: string; cells: Cell[] };
  benchmarks: Array<{ key: string; cells: Cell[] }>;
  funds: FundRowVM[];
};
export type RationaleVM = { title: string; sub: string; paragraphs: Paragraph[]; footer: string };

export type C18VM = { title: string; kpis: Array<{ id: string; label: string; text: string }>; cols: string[]; rows: string[][]; total: string[]; chart: { unit: string; labels: string[]; values: number[] }; notes: string[] };
export type C19Row = { kind: 'universe' | 'benchmark' | 'fund'; cells: Cell[]; /** CR-0039: an index fund or ETF, which no average of active funds is for. */ passive?: true };
/** One category's slides: the universe and benchmark rows open each page, then at most FUNDS_PER_SLIDE funds. */
export type C19Category = { title: string; sub: string; pages: C19Row[][]; /** CR-0039, read by the deck's one table: the unit of the CMV column ("₹ Lakh"), the category and the dates of the figures. */ unit: string; category: string; dates: string };
export type MfaVM =
  | { present: false; lines: string[] }
  | {
    present: true;
    kpis: Array<{ id: string; label: string; text: string }>;
    notes: string[];
    /** The age-gate line, or null (also in `notes`). */
    age: string | null;
    categories: CategoryVM[];
    rationale: Record<string, RationaleVM>;
    slides: { c18: C18VM; c19: C19Category[] };
  };

/** The screen's metric columns after Wt %: key, higher is better (null: never coloured), percent. */
const SCREEN_M: ReadonlyArray<[RiskMetric, boolean | null, boolean]> = [['beta', false, false], ['sd', false, false], ['alpha', true, false], ['sortino', true, false], ['sharpe', true, false], ['corr', null, false], ['ir', true, false], ['dc', false, false], ['r3y', true, true]];
const ALL_M = SCREEN_M.map(([m]) => m);
const SLIDE_M: ReadonlyArray<[RiskMetric, boolean, boolean]> = [['beta', false, false], ['sd', false, false], ['alpha', true, false], ['sortino', true, false], ['sharpe', true, false], ['dc', false, false], ['r3y', true, true]];

function fundCell(f: MfaFund, uni: Universe, m: RiskMetric, hi: boolean | null, pct: boolean): Cell {
  const v = f.rd[m];
  if (!isN(v)) return { text: DASH, tone: null };
  const text = pct ? pv(v) : fv(v);
  const u = peersOf(f, uni)[m];
  if (hi === null || !isN(u) || sameAsPrinted(v, u, pct)) return { text, tone: null };
  return { text, tone: better(v, u, hi) ? 'g' : 'r' };
}
/** The number of funds averaged, and each metric that fewer report (KI-569): "31 active Mid Cap funds; 3Y Rolling: 22". */
export function averagedFunds(uni: Universe, rrCat: string): string {
  const n = (m: RiskMetric): number => uni.n[m] ?? 0;
  const hi = Math.max(...ALL_M.map(n));
  if (hi === 0) return `no active ${rrCat} fund`;
  const fewer = ALL_M.flatMap((m, i) => (n(m) < hi ? [`${COLS[i + 3]}: ${n(m)}`] : []));
  return [`${hi} active ${rrCat} fund${hi === 1 ? '' : 's'}`, ...fewer].join('; ');
}
function uniCell(uni: Universe, m: RiskMetric, pct: boolean): Cell {
  const v = uni[m];
  const n = uni.n[m];
  if (!isN(v) || n === 0) return { text: DASH, tone: null, title: `no active fund in this category reports ${m}` };
  return { text: pct ? pv(v) : fv(v), tone: null, title: `${n} of ${uni.count} active funds contributed` };
}
const bm = (f: (v: unknown) => string, v: unknown): string => (isN(v) ? f(v) : NO_BM);
const plain = (text: string): Cell => ({ text, tone: null });

/** The screen's category header line, as the live tab prints it after the name. */
function catSub(c: MfaCategory, unit: ReturnType<typeof unitOf>): string {
  const n = c.funds.length;
  return `(${n} fund${n > 1 ? 's' : ''}${c.holdings !== n ? ` · ${c.holdings} holdings` : ''} · CMV ${unit.m(c.cmv)}${c.rrCat !== c.dispCat ? ` · RR: ${c.rrCat}` : ''})`;
}

/** The live age-gate line (§4A), a colon in place of the em dash (D-029). */
export function ageLine(young: number, unresolved: number, noRolling = 0): string | null {
  const out: string[] = [];
  if (young) out.push(`${young} fund${young === 1 ? '' : 's'} launched less than 5 years ago: risk ratios and rolling returns not shown`);
  if (unresolved) out.push(`${unresolved} fund${unresolved === 1 ? '' : 's'} whose age could not be resolved: shown blank rather than assumed eligible`);
  if (noRolling) out.push(`${noRolling} fund${noRolling === 1 ? '' : 's'} more than 5 years old without a 3-year rolling return in the risk data: shown as ${DASH}`);
  return out.length ? `${out.join(' · ')}.` : null;
}

export function buildMfaVM(r: MfaResult, o: { unit: DisplayUnit; asOn: string }): MfaVM {
  if (!r.present) return { present: false, lines: [NO_EQUITY_MF, NO_EQUITY_MF_CRITERIA] };
  const unit = unitOf(o.unit);
  const tot = r.totalCmv;
  const rationale: Record<string, RationaleVM> = {};
  const footer = `Analysis based on ${r.riskDate} Risk Ratios data & 3Y rolling returns computed from NAV data${r.riskDate5 ? ` (${r.riskDate5}–${r.riskDate})` : ''}. For informational use only.`;
  let k = 0;
  const categories: CategoryVM[] = r.categories.map((c) => {
    const funds = c.funds.map((f): FundRowVM => {
      const key = `f${++k}`;
      rationale[key] = { title: f.name, sub: `${c.dispCat}${c.rrCat !== c.dispCat ? ` (${c.rrCat})` : ''} · CMV ${unit.t(f.cmv)} ${unit.lab}`, paragraphs: f.rationale, footer };
      const wt = f.cmv === null ? DASH : `${fv(tot > 0 ? (f.cmv / tot) * 100 : 0)}%`;
      return { name: f.name, key, fund: f, cells: [plain(unit.t(f.cmv)), plain(wt), ...SCREEN_M.map(([m, hi, p]) => fundCell(f, c.uni, m, hi, p))] };
    });
    return {
      title: c.dispCat, sub: catSub(c, unit),
      universe: { label: 'Universe Avg', count: `(${averagedFunds(c.uni, c.rrCat)})`, cells: [plain(DASH), plain(DASH), ...SCREEN_M.map(([m, , p]) => uniCell(c.uni, m, p))] },
      benchmarks: c.benchmarks.map((b) => ({
        key: b.key,
        cells: [DASH, DASH, '1.00', bm(fv, b.sd), DASH, bm(fv, b.sortino), bm(fv, b.sharpe), DASH, DASH, '100.00', bm(pv, b.r3y)].map(plain),
      })),
      funds,
    };
  });
  const age = ageLine(r.young, r.unresolved, r.noRolling);
  const gap = r.riskSupplied && r.categories.some((c) => c.benchmarks.some((b) => ![b.sd, b.sortino, b.sharpe, b.r3y].every(isN)));
  const notes = [...(r.riskSupplied ? [] : [NO_RISK]), ...(age ? [age] : [])];
  const kpis = [
    { id: 'funds', label: 'Equity MF Funds', text: String(r.funds) },
    { id: 'cmv', label: 'Total CMV', text: unit.m(tot) },
    { id: 'categories', label: 'Categories', text: String(r.categories.length) },
    { id: 'risk', label: 'With Risk Data', text: String(r.withRisk) },
    { id: 'rolling', label: 'With 3Y Rolling', text: String(r.withRolling) },
  ];
  return { present: true, kpis, notes: [...notes, LEGEND, ...(gap ? [NO_BM_NOTE] : [])], age, categories, rationale, slides: { c18: c18Of(r, unit, o.asOn, notes), c19: c19Of(r, unit, o.asOn) } };
}

function c18Of(r: Extract<MfaResult, { present: true }>, unit: ReturnType<typeof unitOf>, asOn: string, notes: readonly string[]): C18VM {
  const by = new Map(r.categories.map((c) => [c.dispCat, c]));
  const tot = r.totalCmv;
  const rows = r.bySize.map((d) => {
    const c = by.get(d) as MfaCategory;
    return [d, String(c.funds.length), unit.t(c.cmv), tot > 0 ? `${((c.cmv / tot) * 100).toFixed(2)}%` : DASH];
  });
  const dd = r.riskDate || asOn;
  return {
    title: 'Mutual fund analysis: equity portfolio overview',
    kpis: [
      { id: 'cmv', label: 'Total Equity MF CMV', text: unit.m(tot) },
      { id: 'funds', label: 'Total Equity Funds', text: String(r.funds) },
      { id: 'categories', label: 'SEBI Categories', text: String(r.categories.length) },
    ],
    cols: ['Category', '# Funds', `CMV (${unit.lab})`, 'Share of Equity Funds'],
    rows,
    total: ['Total', String(r.funds), unit.m(tot), '100.00%'],
    // in the review's unit, as the table beside it (the live chart is in Crore whatever the unit, so a small book reads 0.00);
    // labels cut at 20 characters as live; at most the slide's C18_BARS bars, the largest first
    chart: { unit: unit.short, labels: r.bySize.slice(0, C18_BARS).map((c) => (c.length > 20 ? `${c.slice(0, 18)}..` : c)), values: r.bySize.slice(0, C18_BARS).map((c) => Number(((by.get(c) as MfaCategory).cmv * unit.scale).toFixed(2))) },
    notes: [...(r.bySize.length > C18_BARS ? [`The chart shows the ${C18_BARS} largest categories; the table lists all ${r.bySize.length}.`] : []), `*Equity Mutual Funds only. CMV in ${unit.cap}. As on ${asOn}. Risk ratios as on ${dd}. 3Y Rolling from NAV data${r.riskDate5 ? ` (${r.riskDate5} to ${dd})` : ''}.`, ...notes],
  };
}

function c19Of(r: Extract<MfaResult, { present: true }>, unit: ReturnType<typeof unitOf>, asOn: string): C19Category[] {
  return r.categories.map((c) => {
    const bmKeys = c.benchmarks.map((b) => b.key);
    const sub = `${c.rrCat !== c.dispCat ? `RR Category: ${c.rrCat} · ` : ''}Averaged: ${averagedFunds(c.uni, c.rrCat)} · Benchmarks: ${bmKeys.length ? bmKeys.join(', ') : DASH}`;
    const universe: C19Row = { kind: 'universe', cells: [plain(`Universe Avg (${averagedFunds(c.uni, c.rrCat)})`), plain(DASH), plain(DASH), ...SLIDE_M.map(([m, , p]) => plain(uniCell(c.uni, m, p).text))] };
    const bms: C19Row[] = c.benchmarks.map((b) => ({ kind: 'benchmark', cells: [b.key, DASH, DASH, '1.00', bm(fv, b.sd), DASH, bm(fv, b.sortino), bm(fv, b.sharpe), '100.00', bm(pv, b.r3y)].map(plain) }));
    const funds: C19Row[] = c.funds.map((f) => ({
      kind: 'fund',
      ...(f.passive ? { passive: true as const } : {}),
      // the live slide's weight is the fund's share of its category
      cells: [plain(f.name), plain(unit.t(f.cmv)), plain(f.cmv !== null && c.cmv > 0 ? `${((f.cmv / c.cmv) * 100).toFixed(2)}%` : DASH), ...SLIDE_M.map(([m, hi, pp]) => fundCell(f, c.uni, m, hi, pp))],
    }));
    const n = Math.max(1, Math.ceil(funds.length / FUNDS_PER_SLIDE));
    const pages = Array.from({ length: n }, (_, p) => [universe, ...bms, ...funds.slice(p * FUNDS_PER_SLIDE, (p + 1) * FUNDS_PER_SLIDE)]);
    return { title: `Mutual fund analysis: ${c.dispCat}`, sub, pages, unit: unit.cap, category: c.dispCat, dates: [asOn && `Portfolio as on ${asOn}.`, (r.riskDate || asOn) && `Risk ratios as on ${r.riskDate || asOn}.`].filter(Boolean).join(' ') };
  });
}

/** The review's as-on as the live page writes it ("30 Sep 2026"), '' when not set. */
export const mfaAsOn = (review: Pick<Review, 'asOn'>): string => (review.asOn.kind === 'value' ? formatDay(review.asOn.v) : '');

/** The view-model of a review and the page's blocks (data/mfa-sources.ts), as the screen and the deck read it. */
export function mfaVMFor(review: Pick<Review, 'asOn' | 'holdings' | 'displayUnit'>, sources: Omit<MfaInput, 'holdings'>): MfaVM {
  return buildMfaVM(mfAnalysis({ holdings: review.holdings, ...sources }), { unit: review.displayUnit, asOn: mfaAsOn(review) });
}
