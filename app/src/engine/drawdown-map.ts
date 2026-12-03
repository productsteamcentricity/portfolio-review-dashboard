// Which index stands for each asset class in the drawdown comparison (W-13; E-149, C-43; Q2 of engine/drawdown.ts,
// answered by the owner on 3 Dec 2026). The map is data (DRAWDOWN_CLASS_MAP), each line carrying the owner's words;
// the blend is built at the client's current class weights and measured by engine/drawdown.ts compareDrawdowns on
// its own rules, unchanged: only days that every weighted series has are used (never filled across a gap), over one
// common period from the latest first day to the earliest last day of the series used (so a late series, such as the
// REITs and InvITs index from 2019, moves the blend's start), month-end points, monthly rebalancing.
//
// The owner's rulings (3 Dec 2026):
// - equity "Split by market cap": Nifty 100, Nifty Midcap 150 and Nifty Smallcap 250 TRI in the client's own large,
//   mid and small cap proportions from the look-through (an input here; the look-through is not wired);
// - debt "Gilt funds to Gilt, rest to Composite": gilt and long-duration funds against the CRISIL 10 Year Gilt Index,
//   all other debt against the CRISIL Composite Bond Index. Gilt and long duration = the debt members of the category
//   table config/performance.json with rank 15 (patterns "constant" and "gilt|g ?sec": Gilt Fund, Gilt Fund with 10
//   year constant duration) or 16 ("long ?duration": Long Duration Fund), on that table's first-match rule, so Medium
//   to Long Duration (rank 13) goes to Composite;
// - hybrid "Moderate 50+50 for all": CRISIL Hybrid 50+50 - Moderate Index;
// - CRISIL values "Use as given, with a note": the note 'crisil-as-published';
// - gold and silver: the two series feed the percentage arithmetic only. No level of either, and no currency wording,
//   is in any output of this module: their own rows are left out of the result (blend only) and no note names them
//   other than as a class left out;
// - REITs and InvITs: the Nifty REITs & InvITs index the owner supplied;
// - a class with no usable series for the period is left out, the rest scaled to 100%, with the note 'class-left-out'.
// Pure: no global, no clock.

import type { IndexPoint } from '../model/index-series.ts';
import type { IndexFileColumn, IndexFileLayout } from '../model/index-series.ts';
import type { DayNumber } from '../model/value.ts';
import { compareDrawdowns, type DrawdownComparison, type Period, type RebalanceRule, type Sampling } from './drawdown.ts';
import { categoryKey } from './returns/performance.ts';
import { formatDay } from './dates.ts';
import config from '../config/performance.json' with { type: 'json' };

export type DrawdownSeriesId =
  | 'NIFTY_100_TRI'
  | 'NIFTY_MIDCAP_150_TRI'
  | 'NIFTY_SMALLCAP_250_TRI'
  | 'CRISIL_10Y_GILT'
  | 'CRISIL_COMPOSITE_BOND'
  | 'CRISIL_HYBRID_50_50_MODERATE'
  | 'NIFTY_REITS_INVITS'
  | 'GOLD'
  | 'SILVER';

export type DrawdownSeriesSpec = {
  id: DrawdownSeriesId;
  /** The name a slide may show; gold and silver are never shown as series (`ownRow` false). */
  label: string;
  publisher: 'NSE Indices' | 'CRISIL' | 'not stated';
  /** How its file is read (ingest/index-series-files.ts). */
  file: { layout: IndexFileLayout; column: IndexFileColumn; indexName: string | null };
  /** Whether the series' own drawdown row may be shown; false: it feeds the blend only. */
  ownRow: boolean;
};

/**
 * The series and the column read. Equity and REITs and InvITs read 'TR Prices' (total return, as the five Index TRI
 * files of D-023); CRISIL reads 'PR Prices', the only column its files fill.
 */
export const DRAWDOWN_SERIES: readonly DrawdownSeriesSpec[] = [
  { id: 'NIFTY_100_TRI', label: 'Nifty 100 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty 100' }, ownRow: true },
  { id: 'NIFTY_MIDCAP_150_TRI', label: 'Nifty Midcap 150 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty Midcap 150' }, ownRow: true },
  { id: 'NIFTY_SMALLCAP_250_TRI', label: 'Nifty Smallcap 250 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty Smallcap 250' }, ownRow: true },
  { id: 'CRISIL_10Y_GILT', label: 'CRISIL 10 Year Gilt Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL 10 Year Gilt Index' }, ownRow: true },
  { id: 'CRISIL_COMPOSITE_BOND', label: 'CRISIL Composite Bond Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL Composite Bond Index' }, ownRow: true },
  { id: 'CRISIL_HYBRID_50_50_MODERATE', label: 'CRISIL Hybrid 50+50 - Moderate Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL Hybrid 50+50 - Moderate Index' }, ownRow: true },
  { id: 'NIFTY_REITS_INVITS', label: 'Nifty REITs & InvITs TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty REITs & InvITs' }, ownRow: true },
  { id: 'GOLD', label: 'Gold', publisher: 'not stated', file: { layout: 'price-history', column: 'Price', indexName: null }, ownRow: false },
  { id: 'SILVER', label: 'Silver', publisher: 'not stated', file: { layout: 'price-history', column: 'Price', indexName: null }, ownRow: false },
];

export function seriesSpec(id: DrawdownSeriesId): DrawdownSeriesSpec {
  return DRAWDOWN_SERIES.find((s) => s.id === id)!;
}

/** The asset classes of the comparison (commodity given as gold and silver). */
export type DrawdownClass = 'equity' | 'debt' | 'hybrid' | 'gold' | 'silver' | 'reits-invits';
export const CLASS_LABEL: Readonly<Record<DrawdownClass, string>> = {
  equity: 'Equity',
  debt: 'Debt',
  hybrid: 'Hybrid',
  gold: 'Gold',
  silver: 'Silver',
  'reits-invits': 'REITs and InvITs',
};

/** A part of a class that one series stands for. */
export type DrawdownSleeve = 'equity-large' | 'equity-mid' | 'equity-small' | 'debt-gilt-long' | 'debt-other' | 'hybrid' | 'gold' | 'silver' | 'reits-invits';

export type DrawdownMapLine = {
  sleeve: DrawdownSleeve;
  assetClass: DrawdownClass;
  series: DrawdownSeriesId;
  /** What the line applies to. */
  scope: string;
  /** The owner's words (3 Dec 2026), or what the owner did. */
  ruling: string;
};

const RULED = '3 Dec 2026';
export const DRAWDOWN_MAP_RULING_DATE = RULED;

export const DRAWDOWN_CLASS_MAP: readonly DrawdownMapLine[] = [
  { sleeve: 'equity-large', assetClass: 'equity', series: 'NIFTY_100_TRI', scope: 'the large cap share of equity, from the look-through', ruling: '"Split by market cap"' },
  { sleeve: 'equity-mid', assetClass: 'equity', series: 'NIFTY_MIDCAP_150_TRI', scope: 'the mid cap share of equity, from the look-through', ruling: '"Split by market cap"' },
  { sleeve: 'equity-small', assetClass: 'equity', series: 'NIFTY_SMALLCAP_250_TRI', scope: 'the small cap share of equity, from the look-through', ruling: '"Split by market cap"' },
  { sleeve: 'debt-gilt-long', assetClass: 'debt', series: 'CRISIL_10Y_GILT', scope: 'gilt and long duration debt funds', ruling: '"Gilt funds to Gilt, rest to Composite"' },
  { sleeve: 'debt-other', assetClass: 'debt', series: 'CRISIL_COMPOSITE_BOND', scope: 'all other debt', ruling: '"Gilt funds to Gilt, rest to Composite"' },
  { sleeve: 'hybrid', assetClass: 'hybrid', series: 'CRISIL_HYBRID_50_50_MODERATE', scope: 'every hybrid fund', ruling: '"Moderate 50+50 for all"' },
  { sleeve: 'gold', assetClass: 'gold', series: 'GOLD', scope: 'gold, in the blend only', ruling: '"they can be used to calculate drawdowns"' },
  { sleeve: 'silver', assetClass: 'silver', series: 'SILVER', scope: 'silver, in the blend only', ruling: '"they can be used to calculate drawdowns"' },
  { sleeve: 'reits-invits', assetClass: 'reits-invits', series: 'NIFTY_REITS_INVITS', scope: 'REITs and InvITs', ruling: 'the owner supplied the Nifty REITs & InvITs index file for this class' },
];

const lineFor = (sleeve: DrawdownSleeve): DrawdownMapLine => DRAWDOWN_CLASS_MAP.find((l) => l.sleeve === sleeve)!;

// ---- debt: gilt and long duration by the category table -------------------------------------------------------

type DebtMember = { match: string; rank: number };
const DEBT_MEMBERS = (config as unknown as { debt: DebtMember[] }).debt;
/** The ranks of config/performance.json's debt members counted as gilt and long duration. */
export const GILT_LONG_RANKS: ReadonlySet<number> = new Set([15, 16]);

/** True when a debt fund's category is gilt or long duration (the first debt member that matches has rank 15 or 16). */
export function isGiltOrLongDuration(category: string | null | undefined): boolean {
  const key = categoryKey(category);
  const member = DEBT_MEMBERS.find((m) => new RegExp(m.match).test(key));
  return member !== undefined && GILT_LONG_RANKS.has(member.rank);
}

// ---- the blend --------------------------------------------------------------------------------------------------

/**
 * The client's current weights by class, on any one scale (values or fractions; each at least 0; 0 when not held).
 * Classes outside these (cash, other commodities) take no part.
 */
export type DrawdownClassInput = {
  equity: number;
  /** The look-through's large, mid and small cap shares of equity, on any one scale; null when it has none. */
  equityMarketCap: { large: number; mid: number; small: number } | null;
  /** Each debt holding (or category total) with its category as the category table reads it. */
  debt: ReadonlyArray<{ category: string | null; weight: number }>;
  hybrid: number;
  gold: number;
  silver: number;
  reitsInvits: number;
};

export type LeftOutReason = 'no-series-for-period' | 'no-market-cap-split';

export type MappedLeg = { sleeve: DrawdownSleeve; series: DrawdownSeriesId; weight: number };
export type MappedWeights = {
  /** Weights of the classes kept, by sleeve, summing to 1 (empty when nothing is kept). */
  legs: MappedLeg[];
  /** Classes held (weight above 0) but left out, with their share of the classes held, before scaling. */
  leftOut: Array<{ assetClass: DrawdownClass; share: number; reason: LeftOutReason }>;
};

function checkWeight(v: number, what: string): void {
  if (!(v >= 0) || !Number.isFinite(v)) throw new Error(`drawdown map: the weight of ${what} must be a number of at least 0`);
}

/**
 * The class weights as series weights. A class is kept only when every series it needs (for a part above 0) is usable;
 * otherwise the whole class is left out (its mix is never changed by a missing part), and the rest is scaled to 100%.
 */
export function mapClassWeights(input: DrawdownClassInput, usable: (id: DrawdownSeriesId) => boolean): MappedWeights {
  for (const k of ['equity', 'hybrid', 'gold', 'silver', 'reitsInvits'] as const) checkWeight(input[k], k);
  let gilt = 0;
  let other = 0;
  for (const d of input.debt) {
    checkWeight(d.weight, 'a debt line');
    if (isGiltOrLongDuration(d.category)) gilt += d.weight;
    else other += d.weight;
  }
  const parts: Array<{ assetClass: DrawdownClass; total: number; split: Array<{ sleeve: DrawdownSleeve; w: number }>; noSplit?: boolean }> = [];
  const cap = input.equityMarketCap;
  if (cap) for (const k of ['large', 'mid', 'small'] as const) checkWeight(cap[k], `${k} cap`);
  const capTotal = cap ? cap.large + cap.mid + cap.small : 0;
  parts.push({
    assetClass: 'equity',
    total: input.equity,
    noSplit: capTotal <= 0,
    split: capTotal > 0
      ? [
          { sleeve: 'equity-large', w: input.equity * (cap!.large / capTotal) },
          { sleeve: 'equity-mid', w: input.equity * (cap!.mid / capTotal) },
          { sleeve: 'equity-small', w: input.equity * (cap!.small / capTotal) },
        ]
      : [],
  });
  parts.push({ assetClass: 'debt', total: gilt + other, split: [{ sleeve: 'debt-gilt-long', w: gilt }, { sleeve: 'debt-other', w: other }] });
  parts.push({ assetClass: 'hybrid', total: input.hybrid, split: [{ sleeve: 'hybrid', w: input.hybrid }] });
  parts.push({ assetClass: 'gold', total: input.gold, split: [{ sleeve: 'gold', w: input.gold }] });
  parts.push({ assetClass: 'silver', total: input.silver, split: [{ sleeve: 'silver', w: input.silver }] });
  parts.push({ assetClass: 'reits-invits', total: input.reitsInvits, split: [{ sleeve: 'reits-invits', w: input.reitsInvits }] });

  const held = parts.filter((p) => p.total > 0);
  const heldTotal = held.reduce((s, p) => s + p.total, 0);
  const out: MappedWeights = { legs: [], leftOut: [] };
  const kept: Array<{ sleeve: DrawdownSleeve; w: number }> = [];
  for (const p of held) {
    const reason: LeftOutReason | null = p.noSplit
      ? 'no-market-cap-split'
      : p.split.some((s) => s.w > 0 && !usable(lineFor(s.sleeve).series))
        ? 'no-series-for-period'
        : null;
    if (reason) out.leftOut.push({ assetClass: p.assetClass, share: p.total / heldTotal, reason });
    else for (const s of p.split) if (s.w > 0) kept.push(s);
  }
  const keptTotal = kept.reduce((s, k) => s + k.w, 0);
  if (keptTotal > 0) out.legs = kept.map((k) => ({ sleeve: k.sleeve, series: lineFor(k.sleeve).series, weight: k.w / keptTotal }));
  return out;
}

// ---- notes ------------------------------------------------------------------------------------------------------

export type DrawdownNoteCode = 'index-data-only' | 'crisil-as-published' | 'class-left-out' | 'late-start' | 'nothing-to-blend';
export type DrawdownNote = { code: DrawdownNoteCode; text: string };

const listOf = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** The notes the slide must carry, as text (no dash in a sentence, D-029). */
export const NOTE_TEXT = {
  'index-data-only': (): string => 'Index data; the blend uses today\'s weights and is not the portfolio\'s own history.',
  'crisil-as-published': (): string => 'CRISIL index values are used as published by CRISIL; whether they include interest income has not been confirmed.',
  'class-left-out': (classes: readonly DrawdownClass[], reason: LeftOutReason): string => {
    const names = listOf(classes.map((c) => CLASS_LABEL[c]));
    const verb = classes.length === 1 ? 'is' : 'are';
    const why = reason === 'no-market-cap-split'
      ? 'its large, mid and small cap split is not available'
      : `no index series covers the period`;
    return `${names} ${verb} left out of the blend because ${why}; the other classes are scaled to 100%.`;
  },
  'late-start': (from: DayNumber): string => `The comparison starts on ${formatDay(from)}, the first day for which every index used has data.`,
  'nothing-to-blend': (): string => 'No asset class held has an index series for the period, so there is no blend.',
} as const;

// ---- the comparison ---------------------------------------------------------------------------------------------

export type ClassDrawdownResult = {
  weights: MappedWeights;
  /** compareDrawdowns on the series used, without the rows of series that feed the blend only (gold, silver). */
  comparison: DrawdownComparison | null;
  notes: DrawdownNote[];
};

/** Fewer points than this in the period: the series is not usable. */
export const MIN_POINTS = 2;

/**
 * The drawdown comparison at the client's class weights. `series` are the levels as read (ascending days); every point
 * after `asOn` is dropped first. Options are compareDrawdowns' (its defaults are the owner's of 25 Nov 2026).
 */
export function compareClassDrawdowns(
  series: Partial<Record<DrawdownSeriesId, readonly IndexPoint[]>>,
  input: DrawdownClassInput,
  asOn: DayNumber,
  options: { sampling?: Sampling; period?: Period; rule?: RebalanceRule } = {},
): ClassDrawdownResult {
  const clipped = new Map<DrawdownSeriesId, IndexPoint[]>();
  for (const spec of DRAWDOWN_SERIES) {
    const pts = (series[spec.id] ?? []).filter((p) => p.day <= asOn);
    if (pts.length >= MIN_POINTS) clipped.set(spec.id, pts);
  }
  const weights = mapClassWeights(input, (id) => clipped.has(id));
  const notes: DrawdownNote[] = [{ code: 'index-data-only', text: NOTE_TEXT['index-data-only']() }];
  const reasons: LeftOutReason[] = ['no-market-cap-split', 'no-series-for-period'];
  for (const r of reasons) {
    const classes = weights.leftOut.filter((l) => l.reason === r).map((l) => l.assetClass);
    if (classes.length > 0) notes.push({ code: 'class-left-out', text: NOTE_TEXT['class-left-out'](classes, r) });
  }
  if (weights.legs.length === 0) {
    notes.push({ code: 'nothing-to-blend', text: NOTE_TEXT['nothing-to-blend']() });
    return { weights, comparison: null, notes };
  }
  const bySeries = new Map<DrawdownSeriesId, number>();
  for (const l of weights.legs) bySeries.set(l.series, (bySeries.get(l.series) ?? 0) + l.weight);
  const used = [...bySeries.keys()];
  const comparison = compareDrawdowns(
    used.map((id) => ({ id, points: clipped.get(id)! })),
    used.map((id) => ({ id, weight: bySeries.get(id)! })),
    options,
  );
  if (used.some((id) => seriesSpec(id).publisher === 'CRISIL')) notes.push({ code: 'crisil-as-published', text: NOTE_TEXT['crisil-as-published']() });
  const firstDays = used.map((id) => clipped.get(id)![0]!.day);
  if (comparison.window && comparison.window.from > Math.min(...firstDays)) {
    notes.push({ code: 'late-start', text: NOTE_TEXT['late-start'](comparison.window.from) });
  }
  comparison.indices = comparison.indices.filter((ix) => seriesSpec(ix.id as DrawdownSeriesId).ownRow);
  return { weights, comparison, notes };
}
