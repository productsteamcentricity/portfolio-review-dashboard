// Which index stands for each asset class in the drawdown comparison (W-13, W-21; E-149, C-43; Q2 of
// engine/drawdown.ts, answered by the owner on 3 Dec 2026). The map is data (DRAWDOWN_CLASS_MAP), each line carrying
// the owner's words; the blend is built at the client's current class weights from an index series set
// (model/index-series.ts `IndexSeriesSet`, ingest/index-series-set.ts) and measured by engine/drawdown.ts
// compareDrawdowns on its own rules, unchanged.
//
// The owner's rulings:
// - 25 Nov 2026 (docs/project-control/DECISION_LOG.md, 25 Nov 2026, "M12a drawdown method"; DATA_DICTIONARY §7
//   "Drawdown comparison"): month-end points, one common period for every index and the blend from the latest first
//   day to the earliest last day of the series used (so a late series, such as the REITs and InvITs index, moves the
//   blend's start), monthly rebalancing, months to recover from the trough. Only days that every weighted series has
//   are used, never filled across a gap (engine/drawdown.ts; Gate B B2 and R4): part of the method accepted that day;
//   the decision log line names questions 1, 3, 4 and 5, not the alignment in words.
// - 3 Dec 2026:
//   - equity "Split by market cap": Nifty 100, Nifty Midcap 150 and Nifty Smallcap 250 TRI in the client's own
//     large, mid and small cap proportions from the look-through (an input here; the look-through is not wired);
//     equity with no such split: "Nifty 500" (the Nifty 500 TRI for the whole class), with the note 'equity-nifty-500';
//   - debt "Gilt funds to Gilt, rest to Composite": gilt and long-duration funds against the CRISIL 10 Year Gilt
//     Index, all other debt against the CRISIL Composite Bond Index. Gilt and long duration = the debt members of the
//     category table config/performance.json with rank 15 (patterns "constant" and "gilt|g ?sec": Gilt Fund, Gilt
//     Fund with 10 year constant duration) or 16 ("long ?duration": Long Duration Fund), on that table's first-match
//     rule. Dynamic Bond, Medium to Long Duration and target-maturity gilt index funds: "Composite Bond" (a category
//     naming an index fund or a target maturity goes to Composite before the table is read, so "Index Funds - G-Sec"
//     is Composite, not Gilt);
//   - hybrid "Moderate 50+50 for all": CRISIL Hybrid 50+50 - Moderate Index;
//   - CRISIL values "Use as given, with a note": the note 'crisil-as-published';
//   - the two bullion series: "Inside the blend only": no row of their own anywhere (`ownRow` false), no level of
//     either and no currency or price wording in any output of this module;
//   - "Keep private": the CRISIL, REITs and InvITs and bullion series are class C, carried by the analyst's data pack
//     only (model/index-series.ts INDEX_SERIES_CLASS; ingest/index-series-set.ts);
//   - REITs and InvITs: the Nifty REITs & InvITs index the owner supplied.
// Every behaviour that is still W-13's or W-21's own choice is marked as a default awaiting the owner where it is made,
// and listed in DEFAULTS_AWAITING_OWNER.
//
// Flags (W-21, Gate B S2 and S5): the result's `flagged` is recomputed after the bullion rows are removed, and every
// reason it is true is shown by a visible row (its missing months, late start or early end), by the blend's missing
// months, or by a note: 'blend-only-gap' (a bullion series misses days of the period), 'early-end' (a series ends
// before the others and cuts the period short: which, and to what day, also in `endsEarly`) or 'no-common-period'.
// Pure: no global, no clock.

import type { IndexPoint, IndexSeriesKey, IndexSeriesSet } from '../model/index-series.ts';
import type { IndexFileColumn, IndexFileLayout } from '../model/index-series.ts';
import type { DayNumber } from '../model/value.ts';
import { compareDrawdowns, type DrawdownComparison, type Period, type RebalanceRule, type Sampling } from './drawdown.ts';
import { categoryKey } from './returns/performance.ts';
import { formatDay } from './dates.ts';
import config from '../config/performance.json' with { type: 'json' };

/** The behaviours still the author's own (each marked in code where it is made). */
export const DEFAULTS_AWAITING_OWNER = [
  'MIN_POINTS: a series needs 2 points in the period to be used',
  'a class missing one of its series (for example small cap) is left out whole; its mix is never changed',
  'the market cap split uses large, mid and small only, scaled to 100% ("Others" not used)',
  'the Nifty REITs & InvITs index is read from its total return column',
  'a late start is noted on any difference in first day, even one day',
  'the wording of every note (NOTE_TEXT)',
  'the bullion series are named by their class (Gold, Silver) in notes',
] as const;

export type DrawdownSeriesId = Exclude<IndexSeriesKey, 'NIFTY_50_TRI'>;

export type DrawdownSeriesSpec = {
  id: DrawdownSeriesId;
  /** The name a slide may show; the bullion series are never shown as series (`ownRow` false). */
  label: string;
  publisher: 'NSE Indices' | 'CRISIL' | 'not stated';
  /** How its file is read (ingest/index-series-files.ts): internal identifiers, never in a result. */
  file: { layout: IndexFileLayout; column: IndexFileColumn; indexName: string | null };
  /** Whether the series' own drawdown row may be shown; false: it feeds the blend only (owner, "Inside the blend only"). */
  ownRow: boolean;
};

/**
 * The series and the column read. Equity reads 'TR Prices' (total return, as the five Index TRI files of D-023);
 * CRISIL reads 'PR Prices', the only column its files fill ("Use as given").
 */
export const DRAWDOWN_SERIES: readonly DrawdownSeriesSpec[] = [
  { id: 'NIFTY_100_TRI', label: 'Nifty 100 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty 100' }, ownRow: true },
  { id: 'NIFTY_MIDCAP_150_TRI', label: 'Nifty Midcap 150 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty Midcap 150' }, ownRow: true },
  { id: 'NIFTY_SMALLCAP_250_TRI', label: 'Nifty Smallcap 250 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty Smallcap 250' }, ownRow: true },
  { id: 'NIFTY_500_TRI', label: 'Nifty 500 TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty 500' }, ownRow: true },
  { id: 'CRISIL_10Y_GILT', label: 'CRISIL 10 Year Gilt Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL 10 Year Gilt Index' }, ownRow: true },
  { id: 'CRISIL_COMPOSITE_BOND', label: 'CRISIL Composite Bond Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL Composite Bond Index' }, ownRow: true },
  { id: 'CRISIL_HYBRID_50_50_MODERATE', label: 'CRISIL Hybrid 50+50 - Moderate Index', publisher: 'CRISIL', file: { layout: 'index-table', column: 'PR Prices', indexName: 'CRISIL Hybrid 50+50 - Moderate Index' }, ownRow: true },
  // DEFAULT AWAITING THE OWNER (W-13's own choice): the total return column, as equity.
  { id: 'NIFTY_REITS_INVITS', label: 'Nifty REITs & InvITs TRI', publisher: 'NSE Indices', file: { layout: 'index-table', column: 'TR Prices', indexName: 'Nifty REITs & InvITs' }, ownRow: true },
  { id: 'GOLD', label: 'Gold', publisher: 'not stated', file: { layout: 'daily-history', column: 'Price', indexName: null }, ownRow: false },
  { id: 'SILVER', label: 'Silver', publisher: 'not stated', file: { layout: 'daily-history', column: 'Price', indexName: null }, ownRow: false },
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
export type DrawdownSleeve =
  | 'equity-large'
  | 'equity-mid'
  | 'equity-small'
  | 'equity-whole'
  | 'debt-gilt-long'
  | 'debt-other'
  | 'hybrid'
  | 'gold'
  | 'silver'
  | 'reits-invits';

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
  { sleeve: 'equity-whole', assetClass: 'equity', series: 'NIFTY_500_TRI', scope: 'equity with no large, mid and small cap split from the look-through', ruling: '"Nifty 500"' },
  { sleeve: 'debt-gilt-long', assetClass: 'debt', series: 'CRISIL_10Y_GILT', scope: 'gilt and long duration debt funds', ruling: '"Gilt funds to Gilt, rest to Composite"' },
  { sleeve: 'debt-other', assetClass: 'debt', series: 'CRISIL_COMPOSITE_BOND', scope: 'all other debt, including Dynamic Bond, Medium to Long Duration and target-maturity gilt index funds', ruling: '"Gilt funds to Gilt, rest to Composite"; those three: "Composite Bond"' },
  { sleeve: 'hybrid', assetClass: 'hybrid', series: 'CRISIL_HYBRID_50_50_MODERATE', scope: 'every hybrid fund', ruling: '"Moderate 50+50 for all"' },
  { sleeve: 'gold', assetClass: 'gold', series: 'GOLD', scope: 'gold, in the blend only', ruling: '"Inside the blend only"' },
  { sleeve: 'silver', assetClass: 'silver', series: 'SILVER', scope: 'silver, in the blend only', ruling: '"Inside the blend only"' },
  { sleeve: 'reits-invits', assetClass: 'reits-invits', series: 'NIFTY_REITS_INVITS', scope: 'REITs and InvITs', ruling: 'the owner supplied the Nifty REITs & InvITs index file for this class' },
];

const lineFor = (sleeve: DrawdownSleeve): DrawdownMapLine => DRAWDOWN_CLASS_MAP.find((l) => l.sleeve === sleeve)!;

// ---- debt: gilt and long duration by the category table -------------------------------------------------------

type DebtMember = { match: string; rank: number };
const DEBT_MEMBERS = (config as unknown as { debt: DebtMember[] }).debt;
/** The ranks of config/performance.json's debt members counted as gilt and long duration. */
export const GILT_LONG_RANKS: ReadonlySet<number> = new Set([15, 16]);
/** Owner, 3 Dec 2026: target-maturity gilt index funds are "Composite Bond". Matched on the category key, first. */
export const COMPOSITE_FIRST = / (index funds?|target maturity) /;

/**
 * True when a debt fund's category is gilt or long duration: it names no index fund and no target maturity, and the
 * first debt member of the category table that matches has rank 15 or 16.
 */
export function isGiltOrLongDuration(category: string | null | undefined): boolean {
  const key = categoryKey(category);
  if (COMPOSITE_FIRST.test(key)) return false;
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

export type LeftOutReason = 'no-series-for-period';

export type MappedLeg = { sleeve: DrawdownSleeve; series: DrawdownSeriesId; weight: number };
export type MappedWeights = {
  /** Weights of the classes kept, by sleeve, summing to 1 (empty when nothing is kept). */
  legs: MappedLeg[];
  /** Classes held (weight above 0) but left out, with their share of the classes held, before scaling. */
  leftOut: Array<{ assetClass: DrawdownClass; share: number; reason: LeftOutReason }>;
  /** How equity is measured when held: by the market cap split, or by the Nifty 500 (no split; owner, 3 Dec 2026). */
  equityBasis: 'market-cap-split' | 'nifty-500' | null;
};

function checkWeight(v: number, what: string): void {
  if (!(v >= 0) || !Number.isFinite(v)) throw new Error(`drawdown map: the weight of ${what} must be a number of at least 0`);
}

/**
 * The class weights as series weights. A class is kept only when every series it needs (for a part above 0) is usable;
 * otherwise the whole class is left out, and the rest is scaled to 100%.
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
  const parts: Array<{ assetClass: DrawdownClass; total: number; split: Array<{ sleeve: DrawdownSleeve; w: number }> }> = [];
  const cap = input.equityMarketCap;
  if (cap) for (const k of ['large', 'mid', 'small'] as const) checkWeight(cap[k], `${k} cap`);
  // DEFAULT AWAITING THE OWNER (W-13's own choice): large, mid and small only, scaled to 100%; "Others" is not used.
  const capTotal = cap ? cap.large + cap.mid + cap.small : 0;
  const split = capTotal > 0;
  parts.push({
    assetClass: 'equity',
    total: input.equity,
    split: split
      ? [
          { sleeve: 'equity-large', w: input.equity * (cap!.large / capTotal) },
          { sleeve: 'equity-mid', w: input.equity * (cap!.mid / capTotal) },
          { sleeve: 'equity-small', w: input.equity * (cap!.small / capTotal) },
        ]
      : // owner, 3 Dec 2026: equity with no market cap split is measured against the "Nifty 500"
        [{ sleeve: 'equity-whole', w: input.equity }],
  });
  parts.push({ assetClass: 'debt', total: gilt + other, split: [{ sleeve: 'debt-gilt-long', w: gilt }, { sleeve: 'debt-other', w: other }] });
  parts.push({ assetClass: 'hybrid', total: input.hybrid, split: [{ sleeve: 'hybrid', w: input.hybrid }] });
  parts.push({ assetClass: 'gold', total: input.gold, split: [{ sleeve: 'gold', w: input.gold }] });
  parts.push({ assetClass: 'silver', total: input.silver, split: [{ sleeve: 'silver', w: input.silver }] });
  parts.push({ assetClass: 'reits-invits', total: input.reitsInvits, split: [{ sleeve: 'reits-invits', w: input.reitsInvits }] });

  const held = parts.filter((p) => p.total > 0);
  const heldTotal = held.reduce((s, p) => s + p.total, 0);
  const out: MappedWeights = { legs: [], leftOut: [], equityBasis: input.equity > 0 ? (split ? 'market-cap-split' : 'nifty-500') : null };
  const kept: Array<{ sleeve: DrawdownSleeve; w: number }> = [];
  for (const p of held) {
    // DEFAULT AWAITING THE OWNER (W-13's own choice; the owner's ruling of 3 Dec 2026 covers no split at all, not one
    // missing series): a class missing the series of any part above 0 is left out whole, its mix never changed.
    if (p.split.some((s) => s.w > 0 && !usable(lineFor(s.sleeve).series))) {
      out.leftOut.push({ assetClass: p.assetClass, share: p.total / heldTotal, reason: 'no-series-for-period' });
    } else for (const s of p.split) if (s.w > 0) kept.push(s);
  }
  const keptTotal = kept.reduce((s, k) => s + k.w, 0);
  if (keptTotal > 0) out.legs = kept.map((k) => ({ sleeve: k.sleeve, series: lineFor(k.sleeve).series, weight: k.w / keptTotal }));
  return out;
}

// ---- notes ------------------------------------------------------------------------------------------------------

export type DrawdownNoteCode =
  | 'index-data-only'
  | 'crisil-as-published'
  | 'equity-nifty-500'
  | 'class-left-out'
  | 'late-start'
  | 'early-end'
  | 'blend-only-gap'
  | 'no-common-period'
  | 'nothing-to-blend';
export type DrawdownNote = { code: DrawdownNoteCode; text: string };

const listOf = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/**
 * How a series is named in a note: its label, or, for a series in the blend only, its class.
 * DEFAULT AWAITING THE OWNER (Gate B N2): the bullion series are named by their class (Gold, Silver), never by a level,
 * a currency or a price word; the owner may prefer no name at all.
 */
export function noteName(id: DrawdownSeriesId): string {
  const spec = seriesSpec(id);
  return spec.ownRow ? spec.label : CLASS_LABEL[spec.id === 'GOLD' ? 'gold' : 'silver'];
}

/**
 * The notes the slide must carry, as text (no dash in a sentence, D-029).
 * DEFAULT AWAITING THE OWNER (W-13's and W-21's own wording): every text below.
 */
export const NOTE_TEXT = {
  'index-data-only': (): string => 'Index data; the blend uses today\'s weights and is not the portfolio\'s own history.',
  'crisil-as-published': (): string => 'CRISIL index values are used as published by CRISIL; whether they include interest income has not been confirmed.',
  'equity-nifty-500': (): string => 'Equity is measured against the Nifty 500 TRI because its large, mid and small cap split is not available.',
  'class-left-out': (classes: readonly DrawdownClass[]): string => {
    const names = listOf(classes.map((c) => CLASS_LABEL[c]));
    const verb = classes.length === 1 ? 'is' : 'are';
    return `${names} ${verb} left out of the blend because no index series covers the period; the other classes are scaled to 100%.`;
  },
  'late-start': (from: DayNumber): string => `The comparison starts on ${formatDay(from)}, the first day for which every index used has data.`,
  'early-end': (to: DayNumber, names: readonly string[]): string =>
    `The comparison ends on ${formatDay(to)}, the last day for which every index used has data: the data for ${listOf(names)} ${names.length === 1 ? 'ends' : 'end'} there.`,
  'blend-only-gap': (names: readonly string[]): string =>
    `${listOf(names)}, used inside the blend only, ${names.length === 1 ? 'has' : 'have'} no data on some days of the period; the blend uses only the days every series has.`,
  'no-common-period': (): string => 'The index series used have no period in common, so nothing is measured.',
  'nothing-to-blend': (): string => 'No asset class held has an index series for the period, so there is no blend.',
} as const;

// ---- the comparison ---------------------------------------------------------------------------------------------

export type ClassDrawdownResult = {
  weights: MappedWeights;
  /** compareDrawdowns on the series used, without the rows of series in the blend only; `flagged` recomputed on what is shown. */
  comparison: DrawdownComparison | null;
  /** The series that end before the others and so end the common period, and that day; null when none does. */
  endsEarly: { series: DrawdownSeriesId[]; to: DayNumber } | null;
  /** True when anything is missing; every reason is a visible row's own field, the blend's missing months or a note. */
  flagged: boolean;
  notes: DrawdownNote[];
};

/**
 * Fewer points than this in the period: the series is not usable.
 * DEFAULT AWAITING THE OWNER (W-13's own choice): 2.
 */
export const MIN_POINTS = 2;

const rowIssue = (ix: DrawdownComparison['indices'][number]): boolean => ix.missingMonths.length > 0 || ix.startsLate || ix.endsEarly;

/**
 * The drawdown comparison at the client's class weights, on the series of `set` up to its as-on date (a later point,
 * if any, is dropped first). Options are compareDrawdowns' (its defaults are the owner's of 25 Nov 2026).
 */
export function compareClassDrawdowns(
  set: IndexSeriesSet,
  input: DrawdownClassInput,
  options: { sampling?: Sampling; period?: Period; rule?: RebalanceRule } = {},
): ClassDrawdownResult {
  const asOn = set.asOn;
  const clipped = new Map<DrawdownSeriesId, IndexPoint[]>();
  for (const spec of DRAWDOWN_SERIES) {
    const pts = (set.series[spec.id] ?? []).filter((p) => p.day <= asOn);
    if (pts.length >= MIN_POINTS) clipped.set(spec.id, pts);
  }
  const weights = mapClassWeights(input, (id) => clipped.has(id));
  const notes: DrawdownNote[] = [{ code: 'index-data-only', text: NOTE_TEXT['index-data-only']() }];
  if (weights.equityBasis === 'nifty-500' && weights.legs.some((l) => l.sleeve === 'equity-whole')) {
    notes.push({ code: 'equity-nifty-500', text: NOTE_TEXT['equity-nifty-500']() });
  }
  const leftOut = weights.leftOut.map((l) => l.assetClass);
  if (leftOut.length > 0) notes.push({ code: 'class-left-out', text: NOTE_TEXT['class-left-out'](leftOut) });
  if (weights.legs.length === 0) {
    notes.push({ code: 'nothing-to-blend', text: NOTE_TEXT['nothing-to-blend']() });
    return { weights, comparison: null, endsEarly: null, flagged: false, notes };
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
  const lastDays = used.map((id) => clipped.get(id)!.at(-1)!.day);
  const span = comparison.window;
  // DEFAULT AWAITING THE OWNER (Gate B N5): a late start is noted on any difference in first day, even one day.
  if (span && span.from > Math.min(...firstDays)) notes.push({ code: 'late-start', text: NOTE_TEXT['late-start'](span.from) });
  let endsEarly: ClassDrawdownResult['endsEarly'] = null;
  if (span && span.to < Math.max(...lastDays)) {
    const series = used.filter((id) => clipped.get(id)!.at(-1)!.day === span.to);
    endsEarly = { series, to: span.to };
    notes.push({ code: 'early-end', text: NOTE_TEXT['early-end'](span.to, series.map(noteName)) });
  }
  if (comparison.period === 'common' && span === null) notes.push({ code: 'no-common-period', text: NOTE_TEXT['no-common-period']() });

  const hidden = comparison.indices.filter((ix) => !seriesSpec(ix.id as DrawdownSeriesId).ownRow);
  const hiddenGaps = hidden.filter(rowIssue).map((ix) => ix.id as DrawdownSeriesId);
  if (hiddenGaps.length > 0) notes.push({ code: 'blend-only-gap', text: NOTE_TEXT['blend-only-gap'](hiddenGaps.map(noteName)) });
  comparison.indices = comparison.indices.filter((ix) => seriesSpec(ix.id as DrawdownSeriesId).ownRow);
  comparison.flagged =
    (comparison.period === 'common' && span === null) ||
    comparison.indices.some(rowIssue) ||
    (comparison.blend !== null && comparison.blend.missingMonths.length > 0) ||
    hiddenGaps.length > 0 ||
    endsEarly !== null;
  return { weights, comparison, endsEarly, flagged: comparison.flagged, notes };
}
