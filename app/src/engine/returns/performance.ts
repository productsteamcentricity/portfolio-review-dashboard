// Section 5's performance tables (parity rows E-31, E-32, E-30; the live page's performance build, 07_engine.js
// 1550-1663, with BUCKET_DEFS 612-622, PERF_GROUPS 636-651 and the benchmark rules 653-736). Pure: the reference
// blocks and their as-on dates are arguments (data/refdata.ts reads the page).
//
// Corrections of the live page, each recorded in tests/parity/performance-ledger.json:
//   - KI-072: the bucket follows the holding's route and class, matched or not: an unmatched PMS, AIF or SIF stays in
//     its own bucket, never an MF bucket; a holding of another class (bonds, deposits...) is not in the tables and is
//     counted; a mutual fund of no known asset class takes its matched record's type, else it is counted (OD-7: never
//     Equity by default).
//   - OD-7, Q-45: one table of buckets, group order and benchmarks (config/performance.json): Equity in the brief's
//     order with each held category's own benchmark rows, hybrid low to high risk, debt overnight to long duration, no
//     2Y column for Debt MF; arbitrage against Nifty 50 Arbitrage; Global, Fund of Funds, commodity, balanced
//     advantage, dynamic asset allocation, multi-asset and equity savings with no benchmark named.
//   - KI-024: a PMS or AIF group gets an equity benchmark only when every holding in it is of asset class Equity (MOD-05's
//     ruling on the financial review of 27 Nov 2026), and then by its category (a debt-like category still none).
//   - KI-073: a named benchmark whose series is absent, or has no figure for the bucket's tenors, is left out and
//     recorded, never an all-dash row.
//   - KI-083: every bucket carries the as-on date of its own block.
//   - CR-0018: the PMS and AIF tables carry their own date; a row of another date, or with a condition on its figures,
//     says so after its name in the live page's words (rowNote); their benchmark rows are the same benchmarks at the
//     tables' date (PA_BENCH), never the mutual-fund monitor's of another date.
//   - KI-054: the Direct list takes a Direct record only for the same scheme (match/rekey.ts directTwin); an ETF keeps
//     its own figures as a single-plan fund; a fund with no Direct twin keeps a blank row, noted and counted.
//   - KI-302 (the owner's answer of 28 Nov 2026 to "How should a fund under one year old show its since-inception
//     return?": "Absolute, and say so"): the since-inception return of a mutual fund under one year old is shown as an
//     absolute return and marked. The mutual-fund monitors annualise such a figure by compounding on a 365-day year,
//     over the days from the fund's inception to the block's PRICE DAY, the day its figures are priced to, which is not
//     the month-end label the table shows (October 2026: Monday 2 Nov for the Regular monitor, Friday 30 Oct for the
//     Direct one). Measured on the committed data: with those days the conversion (1 + SI/100)^(days/365) - 1 returns
//     the vendor's own 1M, 3M or 6M figure, to four decimals, for every fund whose inception is that tenor's start.
//     The price day is used and never displayed (the owner's "No, one label only"). The Moderator's defaults of 28 Nov
//     2026, not the owner's rulings: a fund under 30 days old is a dash (one day of count is a large share of so young
//     a figure); a SIF is a dash at every age (its data does not state whether the figure is annualised, KI-322); a
//     fund whose age cannot be told keeps the data's figure only when a return of one year or more shows it is a
//     year old. Never a figure of unknown basis, never a count to the label (sinceInception below).
// Every fund row is kept, matched or not, with each tenor a Value: the view decides what the screen shows (U-41).

import type { Holding } from '../../model/holding.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import type { ClientId, HoldingId } from '../../model/ids.ts';
import type { ScopeKey } from '../../model/scope.ts';
import type { FundHoldingInput, FundReturnSource, FundWeightedResult } from './portfolio-returns.ts';
import { weightedFundReturn } from './portfolio-returns.ts';
import { isIndexFund, ownIndexKey } from './own-index.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { dayToYmd, formatDay, parseDayText, ymdToDay } from '../dates.ts';
import { isIncluded } from '../aggregate/totals.ts';
import { inMfBook } from '../aggregate/amc.ts';
import { isShareHolding } from '../match/resolve-holdings.ts';
import { holdingClass, nonMfRule, type ProductClassRule } from '../match/product-class.ts';
import { directTwin, directTwinIndex, isDirectKey, singlePlanFor, singlePlanKey, type DirectTwinIndex } from '../match/rekey.ts';
import { directOwnByName, directOwnIndex, directOwnOptions, type DirectOwnIndex } from '../match/direct-own.ts';
import type { MatchOptions } from '../match/instrument.ts';
import config from '../../config/performance.json' with { type: 'json' };

export type BucketKey = 'Equity MF' | 'Hybrid MF' | 'Debt MF' | 'Commodity MF' | 'PMS' | 'AIF' | 'SIF' | 'Direct Equity';
export type Tenor = '1M' | '3M' | '6M' | '1Y' | '2Y' | '3Y' | '5Y' | '10Y' | 'SI';

/** A vendor performance record (MF_PERF, MF_PERF_DIRECT, PMS_PERF, AIF_PERF, SIF_PERF; STOCK_RET has `r` only). */
export type PerfRecord = {
  aum?: number | null;
  inception?: string | null;
  r?: Partial<Record<string, number | null>>;
  mcap?: Partial<Record<'Large' | 'Mid' | 'Small' | 'Others', number | null>>;
  debt?: Partial<Record<'YTM' | 'AvgMat' | 'ModDur', number | null>>;
  type?: string;
  category?: string;
  sheet?: string;
  /** CR-0018 (PMS_PERF, AIF_PERF): the entry's own date when it is not the table's, as written ("31 Jul 2026"). */
  asOn?: string;
  /** CR-0018 (PMS_PERF, AIF_PERF): a condition on the entry's figures ("returns before fees"). */
  note?: string;
};
export type BenchRecord = { name?: string; r?: Partial<Record<string, number | null>> };
type Book<T> = Readonly<Record<string, T>> | null;

/** The blocks the tables read; `asOn` per block (VINTAGE, or an uploaded monitor's date). */
export type PerformanceSources = {
  MF: Book<PerfRecord>;
  MF_DIRECT: Book<PerfRecord>;
  PMS: Book<PerfRecord>;
  AIF: Book<PerfRecord>;
  SIF: Book<PerfRecord>;
  /** CR-0016: the SIFs' Direct plans; absent or null: the Direct list keeps the Regular SIF bucket. */
  SIF_DIRECT?: Book<PerfRecord>;
  STOCK: Book<PerfRecord>;
  BENCH: Book<BenchRecord>;
  /** CR-0018: the benchmark rows of the PMS and AIF tables, at those tables' date; absent or null: BENCH. */
  BENCH_PA?: Book<BenchRecord>;
  asOn: Partial<Record<'MF' | 'MF_DIRECT' | 'PMS' | 'AIF' | 'SIF' | 'SIF_DIRECT' | 'STOCK' | 'BENCH' | 'BENCH_PA', Value<DayNumber>>>;
  /** KI-302: the day each block's figures are priced to (an embedded block: the day recorded for its month,
   * data/price-days.ts; an uploaded monitor: 'uploaded', its price day not known). Used to count a young fund's days;
   * never displayed. */
  priceDay?: Partial<Record<'MF' | 'MF_DIRECT' | 'SIF', PriceDay>>;
  /** PRODUCT_CLASS_RULES, so the routing agrees with the matcher's. */
  rules: readonly ProductClassRule[];
};

/** 'not-applicable' outside the MF buckets and for an unmatched fund. 'single-plan': in the Direct list an ETF (its one
 * plan's figures); in the Regular list a scheme the Regular block carries only as a Direct plan (S3). 'direct-holding'
 * (W-150): in the Regular list, a holding of a Direct plan on its own row at its Direct twin's figures (mfPlanRead). */
export type Plan = 'regular' | 'direct' | 'single-plan' | 'no-direct-twin' | 'not-applicable';

/**
 * How a row's since-inception figure is stated (KI-302). 'annualised': the data's own figure, for a fund at least one
 * year old. 'absolute': the fund is under one year old; the cell is the absolute return over `days` (inception to the
 * block's price day), worked from the data's annualised figure `vendorAnnualised`. 'not-shown': a dash, with the reason in the
 * cell's Value and its kind here.
 */
/** The day a block is priced to; 'uploaded' for an uploaded monitor, whose file states one date that may be its month's
 * label and not its price day (the Moderator's ruling D-A as corrected on 28 Nov 2026 after the delta financial review,
 * R2-1): never counted to. */
export type PriceDay = Value<DayNumber> | 'uploaded';

export type SinceInception =
  | { basis: 'annualised' }
  | { basis: 'absolute'; days: number; vendorAnnualised: number }
  | { basis: 'not-shown'; why: 'basis-not-stated' | 'under-30-days' | 'no-inception' | 'no-price-day' | 'uploaded-monitor' | 'inception-not-before-price-day' | 'cannot-convert' };

export type FundRow = {
  name: string;
  /** The reference record's key, or null when the holding is not matched. */
  key: string | null;
  holdingIds: HoldingId[];
  plan: Plan;
  inception: string | null;
  aum: Value<number>;
  r: Partial<Record<Tenor, Value<number>>>;
  /** KI-302: how the SI cell is stated; absent when the bucket has no SI column or the data has no SI figure. */
  si?: SinceInception;
  mcap: Partial<Record<'Large' | 'Mid' | 'Small' | 'Others', Value<number>>>;
  debt: Partial<Record<'YTM' | 'AvgMat' | 'ModDur', Value<number>>>;
  /** CR-0036 (item 10): in the Regular list, a row standing for a holding of the Direct plan (alone, or beside its Regular
   * holding): the figures are the Regular plan's all the same, and the row says so. */
  heldDirect?: true;
  /** CR-0036 (item 4): the benchmark of the fund's own category, by the one map (config/performance.json): every sentence and
   * reading that compares the fund uses this row, never another member's of its group; absent when the map names none or no
   * series carries it. */
  bench?: BenchRow;
  /** CR-0036 (item 4): an index fund or ETF of the equity, hybrid or debt tables: its `bench` is its own index's row, absent when
   * that index's returns are not on file; never its category's. */
  indexFund?: true;
  /** CR-0036 (item 6): the fund's 3Y return, else its 1Y, less the same tenor of its own category's benchmark, both of this
   * table; absent when the category names none or a figure is missing. */
  excess?: { pct: number; tenor: '3Y' | '1Y'; bench: string };
  /** CR-0018: the date of a PMS or AIF row whose record is of another date than its table; CR-0077: and of a row of the
   * Regular list that shows a Direct plan the plan buys (plan 'direct'); absent elsewhere. */
  ownAsOn?: Value<DayNumber>;
};
export type BenchRow = { name: string; r: Partial<Record<Tenor, Value<number>>> };
export type PerfGroup = {
  label: string;
  funds: FundRow[];
  benchmarks: BenchRow[];
  /** The benchmark names the table gives but no series carries (KI-073). */
  missingBenchmarks: string[];
  /** True when the group shows no benchmark row for want of a name (any reason below); false in SIF and Direct Equity,
   * which have no benchmark rows by design. */
  noBenchmarkNamed: boolean;
  /** Why no benchmark is named: the table names none for the category (OD-7), the category label is not one the table
   * recognises, or (PMS and AIF) not every holding of the group is of asset class Equity (KI-024, MOD-05's ruling of
   * 27 Nov 2026: never an equity index by default). Null when a benchmark is named. */
  noBenchmarkReason: 'not-named' | 'not-recognised' | 'not-all-equity' | null;
};
export type PerfBucket = {
  key: BucketKey;
  cols: Tenor[];
  mcap: boolean;
  debt: boolean;
  /** False for SIF and Direct Equity: no benchmark rows by design. */
  hasBenchmarks: boolean;
  /** The as-on date of the bucket's own block (KI-083). */
  asOn: Value<DayNumber>;
  benchAsOn: Value<DayNumber> | null;
  /** N8 (financial review of 27 Nov 2026): in the Direct list, the date of the Regular block whose figures its
   * single-plan ETF rows show (the bucket's own date is the Direct block's); absent elsewhere. */
  singlePlanAsOn?: Value<DayNumber>;
  /** CR-0016: true on the SIF bucket of the Direct list when its rows are the SIFs' Direct plans. */
  directPlans?: true;
  groups: PerfGroup[];
};
export type PerformanceResult = {
  regular: PerfBucket[];
  /** The Regular list with the MF buckets' funds replaced by their Direct twins (KI-054); null without a Direct block
   * or without a matched mutual fund. */
  direct: PerfBucket[] | null;
  /** Funds of the Direct list with no Direct twin (blank rows), by name. */
  noDirectTwin: string[];
  /** Holdings left out of the tables, with the reason: another class, or a mutual fund of no known class. */
  leftOut: Array<{ holdingId: HoldingId; name: string; reason: 'other-class' | 'mf-class-unknown'; classLabel: string | null;
    /** CR-0079: its record has a return, so it is a kind no table carries rather than a fund without data. */
    onFile?: true }>;
  /** E-147: the weighted 3Y and 5Y returns of the mutual-fund holdings, the family then each client; null when the
   * caller gave no fund-return sources (the tables only), and absent when there is no mutual-fund holding. */
  weighted?: WeightedReturnRow[] | null;
  /** W-108c: the plan each routed mutual-fund holding is read at (mfPlanRead), by holding id, with the same Direct table
   * E-147 reads (the first Direct table of the fund-return sources, else MF_DIRECT). Optional: a result built by hand has
   * none, and a holding with no entry is read as before (as its row's scheme). */
  planReads?: Readonly<Record<string, MfPlanRead>>;
};

/**
 * W-108c (CLAUDE.md rule 3, never another plan's figure; the owner's item 27 of 7 Dec 2026, "Each holding's own plan",
 * KI-398; D136 (2) and D128 (3), the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn
 * them): the plan a mutual-fund holding is read at, ONE decision for E-147 (weightedRows) and Portfolio Quants. The
 * matcher gives a Direct-plan holding ("... - Direct Plan - Growth") the Regular key; its plan is taken from its own name:
 * 'direct' at the Direct twin of that key (directTwin, the same scheme only, KI-054) in `directIndex`; with no twin
 * 'direct-no-record' (the account's plan has no figure: never the Regular figure); a key that itself names a Direct plan
 * (a Direct-only scheme of the Regular block) is that scheme's own figure, 'regular'; no key, 'unmatched'. CR-0077: a line
 * a plan buys from the Direct list has that list's key (`directOnly` says so of a key): 'direct' at that key.
 */
export type MfPlanRead = { plan: 'regular'; key: string } | { plan: 'direct'; key: string } | { plan: 'direct-no-record'; key: string } | { plan: 'unmatched' };

export function mfPlanRead(h: Holding, directIndex: DirectTwinIndex | null, directOnly: (key: string) => boolean = () => false): MfPlanRead {
  const key = h.instrument?.vendorKey ?? null;
  if (key === null) return { plan: 'unmatched' };
  if (directOnly(key)) return { plan: 'direct', key };
  if (isDirectKey(h.instrumentName) && !isDirectKey(key)) {
    const twin = directIndex ? directTwin(key, directIndex) : null;
    return twin !== null ? { plan: 'direct', key: twin } : { plan: 'direct-no-record', key };
  }
  return { plan: 'regular', key };
}

/** E-147's tenors on screen and in the sheet (D-023 point 3). */
export const WEIGHTED_TENORS = ['3y', '5y'] as const;
export type WeightedTenor = (typeof WEIGHTED_TENORS)[number];

/** One scope's weighted returns (E-147): the family, or one client by its per-review id. */
export type WeightedReturnRow = {
  scope: ScopeKey;
  clientId: ClientId | null;
  /** The file's client label (the view puts the analyst's label in its place); null for the family. */
  clientLabel: string | null;
  byTenor: Record<WeightedTenor, FundWeightedResult>;
  /** On the family row only: its mutual-fund holdings that have no client, which are in no client row (L5 of the Gate
   * B of d93da80: the client rows then do not add up to the family, and the view says so). */
  withoutClient?: number;
};

/** CR-0036 (item 6): each holding's return less its category benchmark's, from the Regular list of the Performance tables. */
export function excessByHolding(p: PerformanceResult | null): Map<HoldingId, NonNullable<FundRow['excess']>> {
  const out = new Map<HoldingId, NonNullable<FundRow['excess']>>();
  for (const b of p?.regular ?? []) for (const g of b.groups) for (const f of g.funds) if (f.excess) for (const id of f.holdingIds) out.set(id, f.excess);
  return out;
}

type Member = { match: string; debtOnly?: boolean; bench?: string[]; benchIfHeld?: Array<{ name: string; fundName: string }>; rank?: number };
type Cfg = {
  buckets: Array<{ key: BucketKey; cols: Tenor[]; mcap: boolean; debt: boolean }>;
  commodity: string;
  equityGroups: Array<{ label: string; members: Member[] }>;
  hybrid: Member[];
  debt: Member[];
  alternatives: Member[];
};
const CFG = config as unknown as Cfg;
const re = (s: string): RegExp => new RegExp(s);
const COMMODITY = re(CFG.commodity);

/** A category as the patterns read it: lower case, & as "and", runs of other characters as one space, padded. */
export function categoryKey(s: string | null | undefined): string {
  const words = String(s ?? '').toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter((w) => w !== '');
  return ` ${words.join(' ')} `;
}

/** The legacy normBench key: lower case, the word "tri" and every non-alphanumeric character dropped. */
export function benchKey(name: string): string {
  return name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w !== '' && w !== 'tri').join('');
}

const NO_FIGURE = (what: string): Value<number> => missing(STATUS.NOT_AVAILABLE, what);
function num(x: number | null | undefined, unit: 'pct' | 'cr' | 'years', what: string, source: string): Value<number> {
  return typeof x === 'number' && Number.isFinite(x) ? present(x, unit, { sources: [source], method: 'vendor figure' }) : NO_FIGURE(what);
}

/** The sources whose since-inception figure of a fund under one year old is annualised by compounding to the block's
 * price day: the Regular and the Direct mutual-fund monitor (measured on the committed data, see the header and
 * tests/unit/returns/since-inception.test.ts). */
export const SI_ANNUALISED_SOURCES: ReadonlySet<string> = new Set(['MF_PERF', 'MF_PERF_DIRECT']);
/** The sources whose since-inception figure is not shown at any age, because the data does not state whether it is
 * annualised (the Moderator's interim default of 28 Nov 2026, not the owner's ruling; KI-322): the SIF monitor, whose
 * figures look like absolute NAV returns at every age. */
export const SI_BASIS_NOT_STATED_SOURCES: ReadonlySet<string> = new Set(['SIF_PERF', 'SIF_PERF_DIRECT']);
/** The tenors whose presence shows a fund is at least one year old. */
const LONG_TENORS: readonly Tenor[] = ['1Y', '2Y', '3Y', '5Y', '10Y'];
/** The year the annualised figure is stated on. */
export const SI_YEAR_DAYS = 365;
/** A fund younger than this, in days from its inception to the price day, shows no since-inception return: one day of
 * count is a third of the figure at 3 days old and still 3% at 30, and the vendor's count day varies by a day for about
 * one fund in ten (the Moderator's default of 28 Nov 2026 on the financial review's advice, not the owner's ruling). */
export const SI_MIN_DAYS = 30;

/** The day one calendar year before `day` (28 Feb for a 29 Feb). */
function oneYearBefore(day: DayNumber): DayNumber {
  const { y, m, d } = dayToYmd(day);
  return ymdToDay(y - 1, m, d) ?? ymdToDay(y - 1, m, d - 1)!;
}

/** An inception date as the blocks write it: "YYYY-MM-DD", or a text date with a four-digit year; else null. */
function inceptionDay(text: string | null | undefined): DayNumber | null {
  const t = typeof text === 'string' ? text.trim() : '';
  return t === '' ? null : parseDayText(t);
}

/**
 * KI-302: the since-inception cell of a record and how it is stated; null when the data has no SI figure (the cell is
 * then the usual "no SI return"). `priceDay` is the day the record's block is priced to, never the label.
 *   0. A source whose data does not state the figure's basis (SIF): a dash at every age.
 *   1. The fund's age is known (a readable inception date and the block's price day):
 *      - inception not before the price day: a dash;
 *      - at least one calendar year old: the data's figure, annualised, as given;
 *      - under one year, a source that annualises by compounding: under SI_MIN_DAYS a dash; else the absolute return
 *        (1 + SI/100)^(days/365) - 1, as a percent number; any other source a dash (the basis is not stated).
 *   2. The age is not known (the inception or the price day missing or unreadable): the data's figure as given when
 *      the record has a 1Y or longer return, which only a fund at least one year old has (annualised by convention,
 *      not verified for a PMS or AIF between one and two years old); else a dash naming what is missing.
 */
export function sinceInception(record: PerfRecord, priceDay: PriceDay | undefined, source: string): { value: Value<number>; si: SinceInception } | null {
  const vendor = record.r?.SI;
  if (typeof vendor !== 'number' || !Number.isFinite(vendor)) return null;
  const given = (): { value: Value<number>; si: SinceInception } => ({ value: present(vendor, 'pct', { sources: [source], method: 'vendor figure' }), si: { basis: 'annualised' } });
  const dash = (why: Extract<SinceInception, { basis: 'not-shown' }>['why'], reason: string): { value: Value<number>; si: SinceInception } =>
    ({ value: missing(STATUS.INSUFFICIENT_EVIDENCE, reason, { sources: [source], method: 'since-inception return' }), si: { basis: 'not-shown', why } });
  if (SI_BASIS_NOT_STATED_SOURCES.has(source)) {
    return dash('basis-not-stated', `${source} does not state whether its since-inception return is annualised, so it is not shown`);
  }
  const inc = inceptionDay(record.inception);
  const on = priceDay && priceDay !== 'uploaded' && priceDay.kind === 'value' ? priceDay.v : null;
  if (inc === null || on === null) {
    if (LONG_TENORS.some((t) => typeof record.r?.[t] === 'number')) return given();
    const text = typeof record.inception === 'string' ? record.inception.trim() : '';
    if (inc === null) {
      return dash('no-inception', text === ''
        ? `${source} gives no inception date and no return of one year or more, so the fund cannot be shown to be a year old and its since-inception return is not shown`
        : `the inception date "${text}" in ${source} could not be read and there is no return of one year or more, so its since-inception return is not shown`);
    }
    if (priceDay === 'uploaded') {
      return dash('uploaded-monitor', 'the fund has no return of one year or more, and an uploaded monitor does not state the day its figures are priced to, so the fund\'s days cannot be counted; without the uploaded monitor the page shows this return from its own monthly data, where the fund is at least 30 days old');
    }
    return dash('no-price-day', `the day ${source} is priced to is not known and the fund has no return of one year or more, so its days cannot be counted and its since-inception return is not shown`);
  }
  const days = on - inc;
  if (days <= 0) return dash('inception-not-before-price-day', `the fund's inception (${formatDay(inc)}) is not before the day its data is priced to, so it has no since-inception return yet`);
  if (inc <= oneYearBefore(on)) return given();
  if (!SI_ANNUALISED_SOURCES.has(source)) {
    return dash('basis-not-stated', `the fund is under one year old (inception ${formatDay(inc)}) and ${source} does not state whether its since-inception return is annualised, so it is not shown`);
  }
  if (days < SI_MIN_DAYS) {
    return dash('under-30-days', `the fund is only ${days} days old on the day its data is priced to (inception ${formatDay(inc)}): one day of count is a large share of so young a figure, so its since-inception return is not shown`);
  }
  const base = 1 + vendor / 100;
  if (!(base > 0)) return dash('cannot-convert', `the data's annualised since-inception figure (${vendor}%) is a loss of 100% or more, so no absolute return can be worked from it`);
  const absolute = (Math.pow(base, days / SI_YEAR_DAYS) - 1) * 100;
  return {
    value: present(absolute, 'pct', { sources: [source], method: `absolute return over ${days} days from inception to the block's price day, from the vendor's annualised figure` }),
    si: { basis: 'absolute', days, vendorAnnualised: vendor },
  };
}

/** `bought` (CR-0077): a Direct plan a plan buys: its key is the Direct list's own, and its record that list's. */
type Routed = { h: Holding; bucket: BucketKey; key: string | null; record: PerfRecord | null; bought?: true };

/** CR-0077: a key only the Direct list holds. A held Direct plan has the Regular key from the matcher; a line a plan buys
 * keeps the key of the list it was bought from. A scheme the Regular block carries as a Direct plan is not one (S3). */
const inDirectListOnly = (key: string, regular: object | null | undefined, direct: object | null | undefined): boolean =>
  isDirectKey(key) && !(regular && Object.hasOwn(regular, key)) && !!direct && Object.hasOwn(direct, key);

const RETIREMENT = /\bretirement\b/i;
function bucketOfMf(h: Holding, record: PerfRecord | null): BucketKey | null {
  const words = categoryKey(`${h.instrumentName} ${h.categoryLabel ?? ''}`);
  if (h.assetClass === 'Commodity' || COMMODITY.test(words)) return 'Commodity MF';
  if (h.assetClass === 'Hybrid') return 'Hybrid MF';
  if (h.assetClass === 'Debt') return 'Debt MF';
  if (h.assetClass === 'Equity' || h.assetClass === 'REITs/InvITs') return 'Equity MF';
  /* OD-7: no known class; the matched record's own type decides, else the fund is left out and counted */
  const t = record?.type;
  if (t === 'debt') return 'Debt MF';
  if (t === 'hybrid') return 'Hybrid MF';
  if (t === 'equity') return 'Equity MF';
  if (t === 'other' && record && COMMODITY.test(categoryKey(`${record.sheet ?? ''}`))) return 'Commodity MF';
  return null;
}

function bookOf(s: PerformanceSources, b: BucketKey): Book<PerfRecord> {
  if (b === 'PMS') return s.PMS;
  if (b === 'AIF') return s.AIF;
  if (b === 'SIF') return s.SIF;
  if (b === 'Direct Equity') return s.STOCK;
  return s.MF;
}
function asOnOfBucket(s: PerformanceSources, b: BucketKey, direct: boolean): Value<DayNumber> {
  const k = b === 'PMS' ? 'PMS' : b === 'AIF' ? 'AIF' : b === 'SIF' ? (direct ? 'SIF_DIRECT' : 'SIF') : b === 'Direct Equity' ? 'STOCK' : direct ? 'MF_DIRECT' : 'MF';
  return s.asOn[k] ?? missing(STATUS.NOT_AVAILABLE, `the ${k} block records no as-on date`);
}

/** The price day of a bucket's own block (the Regular block for the mutual-fund buckets); PMS and AIF have none. */
function priceDayOfBucket(s: PerformanceSources, b: BucketKey): PriceDay | undefined {
  return b === 'SIF' ? s.priceDay?.SIF : b.endsWith(' MF') ? s.priceDay?.MF : undefined;
}

/** Routes the included holdings to buckets (KI-072). */
function route(holdings: readonly Holding[], s: PerformanceSources, leftOut: PerformanceResult['leftOut']): Routed[] {
  const out: Routed[] = [];
  for (const h of holdings.filter(isIncluded)) {
    const ref = h.instrument;
    const key = ref?.vendorKey ?? null;
    if (isShareHolding(h, s.rules) && !nonMfRule(h.product, s.rules, h.instrumentName)) {
      out.push({ h, bucket: 'Direct Equity', key, record: key && s.STOCK ? s.STOCK[key] ?? null : null });
      continue;
    }
    const c = holdingClass(h.product, s.rules, h.instrumentName);
    if (c.kind === 'other') {
      leftOut.push({ holdingId: h.id, name: h.instrumentName, reason: 'other-class', classLabel: c.label });
      continue;
    }
    const pc = c.productClass;
    if (pc === 'PMS' || pc === 'AIF' || pc === 'SIF') {
      const book = bookOf(s, pc);
      /* a key whose record is not in this bucket's book is no match here (as for a mutual fund below): the row is
         "not matched to reference data", never a matched fund "with no returns" (Gate B of 80e875e, note N2) */
      const rec = key && book ? book[key] ?? null : null;
      out.push({ h, bucket: pc, key: rec ? key : null, record: rec });
      continue;
    }
    const bought = key !== null && inDirectListOnly(key, s.MF, s.MF_DIRECT);
    const record = key && bought ? s.MF_DIRECT![key]! : key && s.MF ? s.MF[key] ?? null : null;
    /* the Direct list keeps retirement plans that hold shares on its sheet "Debt Oriented": they stay without a table, as their Regular plans do */
    const b = bucketOfMf(h, bought && RETIREMENT.test(h.instrumentName) ? null : record);
    if (b === null) {
      const onFile = Object.values(record?.r ?? {}).some((v) => typeof v === 'number');
      leftOut.push({ holdingId: h.id, name: h.instrumentName, reason: 'mf-class-unknown', classLabel: null, ...(onFile ? { onFile: true as const } : {}) });
      continue;
    }
    out.push({ h, bucket: b, key: record ? key : null, record, ...(bought ? { bought } : {}) });
  }
  return out;
}

/** CR-0018: the benchmark block of a bucket: PA_BENCH for a PMS or AIF table that has its own date, else BENCH_RET. */
function benchOf(bucket: BucketKey, s: PerformanceSources): { book: Book<BenchRecord>; asOn: Value<DayNumber> | undefined; source: string } {
  const own = (bucket === 'PMS' || bucket === 'AIF') && s.BENCH_PA && s.asOn[bucket]?.kind === 'value';
  return own ? { book: s.BENCH_PA!, asOn: s.asOn.BENCH_PA, source: 'PA_BENCH' } : { book: s.BENCH, asOn: s.asOn.BENCH, source: 'BENCH_RET' };
}

/** CR-0018: what a PMS or AIF row says after its name, in the live page's words (perfNote): its record's date when it is
 * not the table's, and the condition on its figures; '' when there is neither. */
function rowNote(bucket: BucketKey, record: PerfRecord | null, tableDate: Value<DayNumber>): { text: string; ownAsOn?: Value<DayNumber> } {
  if ((bucket !== 'PMS' && bucket !== 'AIF') || !record) return { text: '' };
  const other = record.asOn && !(tableDate.kind === 'value' && formatDay(tableDate.v) === record.asOn) ? record.asOn : null;
  const parts = [other === null ? '' : `as on ${other}`, record.note ?? ''].filter((x) => x !== '');
  const text = parts.length > 0 ? ` (${parts.join('; ')})` : '';
  if (other === null) return { text };
  const d = parseDayText(other);
  return { text, ownAsOn: d === null ? missing(STATUS.INVALID_SOURCE, `the entry's date "${other}" is not a date`) : present(d, 'date', { sources: [`${bucket}_PERF`], method: "the entry's own date", asOf: other }) };
}

function benchRow(name: string, cols: readonly Tenor[], bench: ReturnType<typeof benchOf>): BenchRow | null {
  const rec = bench.book ? bench.book[benchKey(name)] : undefined;
  if (!rec) return null;
  const r: BenchRow['r'] = {};
  let any = false;
  for (const c of cols) {
    const v = num(rec.r?.[c], 'pct', `no ${c} figure for ${rec.name ?? name}`, bench.source);
    if (v.kind === 'value') any = true;
    r[c] = v;
  }
  return any ? { name: rec.name ?? name, r } : null;
}

/** An index fund's own index as a benchmark row (engine/returns/own-index.ts); an equity table's only: the index table names
 * no debt index fund's index. */
function ownIndexRow(schemeName: string, bucket: BucketKey, cols: readonly Tenor[], bench: ReturnType<typeof benchOf>): BenchRow | null {
  const key = bucket === 'Equity MF' && bench.book ? ownIndexKey(schemeName, bench.book) : null;
  return key === null ? null : benchRow(bench.book![key]!.name!, cols, bench);
}

function fundRow(name: string, key: string | null, record: PerfRecord | null, cols: readonly Tenor[], plan: Plan, source: string, ids: HoldingId[], priceDay?: PriceDay): FundRow {
  const r: FundRow['r'] = {};
  for (const c of cols) r[c] = record ? num(record.r?.[c], 'pct', `no ${c} return in ${source}`, source) : NO_FIGURE(key ? `no ${c} return in ${source}` : 'the holding is not matched to reference data');
  /* KI-302: the SI cell follows the fund's age on its own block's price day */
  const si = record && cols.includes('SI') ? sinceInception(record, priceDay, source) : null;
  if (si) r.SI = si.value;
  const mcap: FundRow['mcap'] = {};
  const debt: FundRow['debt'] = {};
  if (record?.mcap) for (const k of ['Large', 'Mid', 'Small', 'Others'] as const) mcap[k] = num(record.mcap[k], 'pct', `no ${k} share`, source);
  if (record?.debt) for (const k of ['YTM', 'AvgMat', 'ModDur'] as const) debt[k] = num(record.debt[k], k === 'YTM' ? 'pct' : 'years', `no ${k}`, source);
  const inception = record && typeof record.inception === 'string' && record.inception.trim() !== '' ? record.inception : null;
  return { name, key, holdingIds: ids, plan, inception, aum: record ? num(record.aum, 'cr', 'no AUM', source) : NO_FIGURE('the holding is not matched to reference data'), r, mcap, debt, ...(si ? { si: si.si } : {}) };
}

/** The category a row is grouped under: the base file's; a PMS or AIF the data files as debt stands under "Debt PMS" or
 * "Debt AIF" whatever the base file calls it, as on the live page (CR-0018), so it is never set against an equity index. */
function groupCategory(x: Routed, bucket: BucketKey): string {
  const c = x.h.categoryLabel ?? 'Other';
  return (bucket === 'PMS' || bucket === 'AIF') && /debt/i.test(x.record?.category ?? '') && !/debt/i.test(c) ? `Debt ${bucket}` : c;
}

type GroupSpec = { label: string; cats: string[]; members: Member[] };

/** The groups of a bucket, in the table's order; categories the table does not place follow, in first-seen order. */
function groupsOf(bucket: BucketKey, cats: readonly string[]): GroupSpec[] {
  const firstMember = (list: readonly Member[], c: string): Member | null => list.find((m) => re(m.match).test(categoryKey(c))) ?? null;
  if (bucket === 'Equity MF') {
    const used = new Set<string>();
    const out: GroupSpec[] = [];
    for (const g of CFG.equityGroups) {
      const placed = cats.filter((c) => !used.has(c) && firstMember(g.members, c) !== null);
      if (placed.length === 0) continue;
      placed.forEach((c) => used.add(c));
      out.push({ label: g.label, cats: placed, members: placed.map((c) => firstMember(g.members, c)!) });
    }
    for (const c of cats) if (!used.has(c)) out.push({ label: c, cats: [c], members: [] });
    return out;
  }
  const list = bucket === 'Hybrid MF' ? CFG.hybrid : bucket === 'Debt MF' ? CFG.debt : bucket === 'PMS' || bucket === 'AIF' ? CFG.alternatives : [];
  const specs = cats.map((c, i) => {
    const m = firstMember(list, c);
    return { spec: { label: c, cats: [c], members: m ? [m] : [] }, rank: m ? (m.rank ?? list.indexOf(m)) : Number.MAX_SAFE_INTEGER, i };
  });
  /* hybrid and debt in the table's risk order (Q-45); PMS, AIF and the rest keep the order of first appearance */
  if (bucket === 'Hybrid MF' || bucket === 'Debt MF') specs.sort((a, b) => (a.rank - b.rank) || (a.i - b.i));
  return specs.map((x) => x.spec);
}

/** The benchmark a member of the table names for a fund: the one of a condition its name meets, else the member's first. */
const memberBench = (m: Member, fundName: string): string | undefined => (m.benchIfHeld ?? []).find((cb) => re(cb.fundName).test(categoryKey(fundName)))?.name ?? m.bench?.[0];

/** CR-0036 (item 4): the benchmark the one map names for a fund of a mutual-fund category, or null. */
export function ownBenchmarkName(bucket: BucketKey, category: string, fundName = ''): string | null {
  const m = groupsOf(bucket, [category])[0]?.members[0];
  return m ? memberBench(m, fundName) ?? null : null;
}

/** CR-0020 (W-235): whether the performance table names a benchmark for a category of a bucket: the member of the table the
 * category is placed under (groupsOf) names one. A group whose member names none (a fund of funds, a global fund, a
 * commodity fund, some hybrid categories) has no benchmark row, and its funds are read against none. The current
 * dashboard's CIO adapter imports this, so that both dashboards read a fund against a benchmark by the same table. */
export function namesBenchmarkFor(bucket: BucketKey, category: string): boolean {
  const g = groupsOf(bucket, [category])[0];
  return !!g && g.members.some((m) => (m.bench?.length ?? 0) > 0 || (m.benchIfHeld?.length ?? 0) > 0);
}

/** N11: one index of the Direct block's keys per block object (the block is not changed after it is read). */
const TWIN_INDEX = new WeakMap<object, DirectTwinIndex>();
function twinIndexOf(block: object): DirectTwinIndex {
  let ix = TWIN_INDEX.get(block);
  if (!ix) { ix = directTwinIndex(Object.keys(block)); TWIN_INDEX.set(block, ix); }
  return ix;
}

/** CR-0026: one own-name index per pair of Direct and Regular blocks (the blocks are not changed after they are read). */
type OwnLookup = { ix: DirectOwnIndex; opts: MatchOptions };
const OWN_INDEX = new WeakMap<object, WeakMap<object, OwnLookup>>();
function ownIndexOf(s: PerformanceSources): OwnLookup {
  const dir = s.MF_DIRECT!, reg = s.MF ?? {};
  let byReg = OWN_INDEX.get(dir);
  if (!byReg) { byReg = new WeakMap(); OWN_INDEX.set(dir, byReg); }
  let o = byReg.get(reg);
  if (!o) {
    o = { ix: directOwnIndex(Object.keys(dir), Object.keys(reg)), opts: directOwnOptions([Object.keys(reg), Object.keys(s.SIF ?? {}), Object.keys(s.AIF ?? {})]) };
    byReg.set(reg, o);
  }
  return o;
}

function buildBucket(bucket: BucketKey, routed: readonly Routed[], s: PerformanceSources, direct: boolean, noTwin: string[], planIndex: DirectTwinIndex | null = null): PerfBucket {
  const def = CFG.buckets.find((b) => b.key === bucket)!;
  const cols = def.cols;
  const byCat = new Map<string, Routed[]>();
  for (const x of routed) {
    const c = groupCategory(x, bucket);
    const g = byCat.get(c);
    if (g) g.push(x);
    else byCat.set(c, [x]);
  }
  const directKeys = direct && s.MF_DIRECT ? twinIndexOf(s.MF_DIRECT) : new Map<string, readonly string[]>();
  /* CR-0026: the Direct record by the holding's own name (match/direct-own.ts), with the new dashboard's matcher */
  const ownIx = direct && bucket.endsWith(' MF') && s.MF_DIRECT ? ownIndexOf(s) : null;
  const source = bucket === 'PMS' ? 'PMS_PERF' : bucket === 'AIF' ? 'AIF_PERF' : bucket === 'SIF' ? 'SIF_PERF' : bucket === 'Direct Equity' ? 'STOCK_RET' : 'MF_PERF';
  const mfBucket = bucket.endsWith(' MF');
  const sifDirect = direct && bucket === 'SIF' && s.SIF_DIRECT ? s.SIF_DIRECT : null;
  const sifKeys = sifDirect ? twinIndexOf(sifDirect) : null;
  const hasBenchmarks = bucket !== 'SIF' && bucket !== 'Direct Equity';
  const bench = benchOf(bucket, s);
  const asOn = asOnOfBucket(s, bucket, direct && (mfBucket || sifDirect !== null));
  const groups: PerfGroup[] = groupsOf(bucket, [...byCat.keys()]).map((g) => {
    /* W-150: the rows of one scheme (its Regular row and the rows of its Direct-plan holdings) stand together, at the
       scheme's first-seen place, each plan's row in first-seen order; a book with no Direct-plan holding keeps one row
       per scheme, in the order as before */
    const clusters = new Map<string, FundRow[]>();
    const seen = new Map<string, FundRow>();
    for (const c of g.cats) {
      for (const x of byCat.get(c)!) {
        const anchor = x.key ?? `name:${x.h.instrumentName}`;
        /* CR-0036 (item 10, the owner's brief of 26 Dec 2026; it replaces W-150's own row at the Direct figures): the Regular
           list shows the Regular plan's figures for every fund, one row per scheme; a row a Direct-plan holding stands in is
           marked (heldDirect) */
        const heldDirect = !direct && mfBucket && x.key !== null && !isDirectKey(x.key) && isDirectKey(x.h.instrumentName);
        const dedup = anchor;
        const known = seen.get(dedup);
        if (known) { known.holdingIds.push(x.h.id); if (heldDirect) known.heldDirect = true; continue; }
        let row: FundRow;
        let own: string | null = null;
        const name = bucket === 'PMS' && x.key ? x.key : x.h.instrumentName;
        /* CR-0026: a mutual fund with no Regular record reads, in the Direct list, the Direct record of its own name */
        const ownNoKey = ownIx && !x.key ? directOwnByName(x.h.instrumentName, ownIx.ix, ownIx.opts) : null;
        if (x.bought) {
          /* CR-0077: a Direct plan the plan buys, at the plan its name says, in both lists; its date when it is not the table's */
          row = fundRow(name, x.key, x.record, cols, 'direct', 'MF_PERF_DIRECT', [x.h.id], s.priceDay?.MF_DIRECT);
          const own = asOnOfBucket(s, bucket, true);
          if (!direct && !(own.kind === 'value' && asOn.kind === 'value' && own.v === asOn.v)) row.ownAsOn = own;
        } else if (direct && mfBucket && x.key) {
          const twin = directTwin(x.key, directKeys);
          if (twin !== null) row = fundRow(name, twin, s.MF_DIRECT![twin]!, cols, 'direct', 'MF_PERF_DIRECT', [x.h.id], s.priceDay?.MF_DIRECT);
          /* a single-plan ETF shows the Regular block's figures, so its age is counted to that block's price day (N8) */
          /* CR-0021: and any other single-plan key (singlePlanKey: no plan marker), as the live page; only for a holding
             whose own name states no plan or reads as an ETF's (singlePlanFor) */
          else if (((/(^| )etfs?( |$)/.test(categoryKey(x.key)) && !/ (fund of funds?|fofs?) /.test(categoryKey(x.key))) || singlePlanKey(x.key)) && singlePlanFor(x.h.instrumentName, x.key)) row = fundRow(name, x.key, x.record, cols, 'single-plan', source, [x.h.id], priceDayOfBucket(s, bucket));
          /* CR-0026: no twin and no single plan: the Direct record of the holding's own name, the Regular record
             competing (when that record is the best match, the scheme has no Direct record of its own here) */
          else if (ownIx && (own = directOwnByName(x.h.instrumentName, ownIx.ix, ownIx.opts, x.key)) !== null) row = fundRow(name, own, s.MF_DIRECT![own]!, cols, 'direct', 'MF_PERF_DIRECT', [x.h.id], s.priceDay?.MF_DIRECT);
          else {
            row = fundRow(name, null, null, cols, 'no-direct-twin', 'MF_PERF_DIRECT', [x.h.id]);
            for (const t of cols) row.r[t] = missing(STATUS.NOT_AVAILABLE, 'no Direct plan of this scheme in the Direct data');
            noTwin.push(name);
          }
        } else if (ownNoKey !== null) {
          row = fundRow(name, ownNoKey, s.MF_DIRECT![ownNoKey]!, cols, 'direct', 'MF_PERF_DIRECT', [x.h.id], s.priceDay?.MF_DIRECT);
        } else if (sifDirect && sifKeys && x.key) {
          /* CR-0016: a SIF's own Direct plan, or a blank row; never its Regular figures in the Direct list */
          const twin = directTwin(x.key, sifKeys);
          if (twin !== null) row = fundRow(name, twin, sifDirect[twin]!, cols, 'direct', 'SIF_PERF_DIRECT', [x.h.id]);
          else {
            row = fundRow(name, null, null, cols, 'no-direct-twin', 'SIF_PERF_DIRECT', [x.h.id]);
            for (const t of cols) row.r[t] = missing(STATUS.NOT_AVAILABLE, 'no Direct plan of this scheme in the Direct data');
            noTwin.push(name);
          }
        } else {
          /* S3 (financial review of 27 Nov 2026): a scheme the Regular block carries only as a Direct plan (12 Zerodha
             schemes and one JioBlackRock today) is its own single plan, never labelled Regular */
          const plan: Plan = !mfBucket || !x.key ? 'not-applicable' : isDirectKey(x.key) ? 'single-plan' : 'regular';
          const own = rowNote(bucket, x.record, asOn);
          row = fundRow(`${name}${own.text}`, x.key, x.record, cols, plan, source, [x.h.id], priceDayOfBucket(s, bucket));
          if (own.ownAsOn) row.ownAsOn = own.ownAsOn;
        }
        if (heldDirect) row.heldDirect = true;
        if (mfBucket && bucket !== 'Commodity MF' && isIndexFund(x.h.categoryLabel, x.h.instrumentName, x.record?.sheet)) row.indexFund = true;
        seen.set(dedup, row);
        const cluster = clusters.get(anchor);
        if (cluster) cluster.push(row);
        else clusters.set(anchor, [row]);
      }
    }
    const funds: FundRow[] = [...clusters.values()].flat();
    const benchmarks: BenchRow[] = [];
    const missingBenchmarks: string[] = [];
    const names: string[] = [];
    /* KI-024 (rule 4; MOD-05's ruling on the financial review of 27 Nov 2026): a PMS or AIF group is compared with an
       equity index only when every holding in it is of asset class Equity. The test reads the holdings, never the
       category label: a blank or generic category ("Category II", "High Yield") groups debt and equity products. */
    const alternative = bucket === 'PMS' || bucket === 'AIF';
    const allEquity = g.cats.every((c) => byCat.get(c)!.every((x) => x.h.assetClass === 'Equity'));
    /* D229 (the live page's rule, CR-0018): a group the table names as debt takes its bond index when every holding in it is
       debt, by the base file's asset class or the data's own category; never an equity index, and never on the label alone */
    const allDebt = g.cats.every((c) => byCat.get(c)!.every((x) => x.h.assetClass === 'Debt' || /debt/i.test(x.record?.category ?? '')));
    const members = !alternative || allEquity ? g.members.filter((m) => !alternative || !m.debtOnly || allDebt) : allDebt ? g.members.filter((m) => m.debtOnly) : [];
    for (const m of members) {
      for (const n of m.bench ?? []) if (!names.includes(n)) names.push(n);
      for (const cb of m.benchIfHeld ?? []) {
        const held = g.cats.some((c) => byCat.get(c)!.some((x) => re(cb.fundName).test(categoryKey(x.h.instrumentName))));
        if (held && !names.includes(cb.name)) names.push(cb.name);
      }
    }
    for (const n of names) {
      const b = benchRow(n, cols, bench);
      if (b) benchmarks.push(b);
      else missingBenchmarks.push(n);
    }
    /* CR-0036: each fund against its own category's benchmark, never another member's of the group */
    if (members.length > 0) {
      for (const c of g.cats) {
        const m = bucket === 'Equity MF' ? g.members[g.cats.indexOf(c)] : members[0];
        if (!m) continue;
        for (const x of byCat.get(c)!) {
          const row = seen.get(x.key ?? `name:${x.h.instrumentName}`);
          if (!row || row.bench) continue;
          const bn = row.indexFund ? undefined : memberBench(m, x.h.instrumentName);
          const b = row.indexFund ? ownIndexRow(x.h.instrumentName, bucket, cols, bench) : bn === undefined ? null : benchRow(bn, cols, bench);
          if (!b) continue;
          row.bench = b;
          if (row.ownAsOn) continue; // CR-0018: a row of another date is not set against the table's benchmark
          for (const t of ['3Y', '1Y'] as const) {
            const fr = row.r[t], br = b.r[t];
            if (fr?.kind === 'value' && br?.kind === 'value') { row.excess = { pct: fr.v - br.v, tenor: t, bench: b.name }; break; }
          }
        }
      }
    }
    const noBenchmarkNamed = hasBenchmarks && names.length === 0;
    /* Commodity MF has no member table: gold and silver have no benchmark named until the Products team names one (OD-7),
       which is not an unrecognised label (S-A of the delta review, 27 Nov 2026) */
    const noBenchmarkReason = !noBenchmarkNamed ? null
      : alternative && !allEquity ? 'not-all-equity'
        : g.members.length === 0 && bucket !== 'Commodity MF' ? 'not-recognised' : 'not-named';
    return { label: g.label, funds, benchmarks, missingBenchmarks, noBenchmarkNamed, noBenchmarkReason };
  });
  const benchAsOn = groups.some((g) => g.benchmarks.length > 0) ? (bench.asOn ?? missing(STATUS.NOT_AVAILABLE, `${bench.source} records no as-on date`)) : null;
  const out: PerfBucket = { key: bucket, cols, mcap: def.mcap, debt: def.debt, hasBenchmarks, asOn, benchAsOn, groups };
  if (sifDirect) out.directPlans = true;
  if (direct && mfBucket && groups.some((g) => g.funds.some((f) => f.plan === 'single-plan'))) out.singlePlanAsOn = asOnOfBucket(s, bucket, false);
  return out;
}

/**
 * E-147 (D-023 point 3; NB-04's engine/returns/portfolio-returns.ts): the weighted 3Y and 5Y returns of the scope's
 * mutual-fund holdings, the family and then each client in the order of first appearance. The mutual-fund holdings are
 * the fund-house book's, holding by holding (inMfBook, aggregate/amc.ts; W-108b, the Moderator's decision D128 (1) under
 * the owner's delegation of 10 Dec 2026, he can overturn it): a holding of the book with no figure stays in the MF value
 * and is counted as not matched, and a holding outside the book (a government security, a SIF product, NPS, a ULIP) is
 * not in the MF value. The sources are in the caller's order (the uploaded MF Monitor, then the embedded one).
 *
 * The plan (B1 of the follow-up's financial review, 27 Nov 2026; CLAUDE.md rule 3: never another plan's figure): the
 * matcher resolves a mutual fund in MF_PERF and reads Regular and Direct names alike, so a holding of a Direct plan
 * ("... - Direct Plan - Growth") gets the Regular key. Its plan is then taken from its own name: a Direct-plan holding
 * is read from the Direct twin of that key (directTwin, the same scheme only, KI-054) in the first Direct table of the
 * sources, plan 'direct'; with no twin it is excluded and counted ('plan-mismatch': the account's plan has no figure),
 * never weighted at the Regular figure. A key that itself names a Direct plan (a Direct-only scheme MF_PERF carries) is
 * that scheme's own figure and is read as it is.
 */
function weightedRows(holdings: readonly Holding[], sources: readonly FundReturnSource[], directOnly: (key: string) => boolean): WeightedReturnRow[] {
  const mf = holdings.filter(inMfBook);
  if (mf.length === 0) return [];
  const directFunds = sources.find((x) => x.plans.direct)?.plans.direct?.funds;
  const directIndex = directFunds ? twinIndexOf(directFunds) : null;
  const input = (h: Holding): FundHoldingInput => {
    const pr = mfPlanRead(h, directIndex, directOnly);
    if (pr.plan === 'unmatched') return { holdingId: h.id, schemeName: null, plan: null, cmvCr: h.cmv };
    if (pr.plan === 'direct') return { holdingId: h.id, schemeName: pr.key, plan: 'direct', accountPlan: 'direct', cmvCr: h.cmv };
    if (pr.plan === 'direct-no-record') return { holdingId: h.id, schemeName: pr.key, plan: 'regular', accountPlan: 'direct', cmvCr: h.cmv };
    return { holdingId: h.id, schemeName: pr.key, plan: 'regular', cmvCr: h.cmv };
  };
  const row = (scope: ScopeKey, clientId: ClientId | null, clientLabel: string | null, members: readonly Holding[]): WeightedReturnRow => {
    const ins = members.map(input);
    const byTenor = Object.fromEntries(WEIGHTED_TENORS.map((t) => [t, weightedFundReturn(ins, sources, t, scope)])) as Record<WeightedTenor, FundWeightedResult>;
    return { scope, clientId, clientLabel, byTenor };
  };
  const out: WeightedReturnRow[] = [{ ...row('family', null, null, mf), withoutClient: mf.filter((h) => h.clientId === null).length }];
  const clients: ClientId[] = [];
  for (const h of mf) if (h.clientId !== null && !clients.includes(h.clientId)) clients.push(h.clientId);
  for (const c of clients) {
    const members = mf.filter((h) => h.clientId === c);
    out.push(row(`client:${c}`, c, members[0]!.clientLabel, members));
  }
  return out;
}

export function computePerformance(holdings: readonly Holding[], s: PerformanceSources, opts: { fundSources?: readonly FundReturnSource[] } = {}): PerformanceResult {
  const leftOut: PerformanceResult['leftOut'] = [];
  const routed = route(holdings, s, leftOut);
  const present = CFG.buckets.map((b) => b.key).filter((k) => routed.some((x) => x.bucket === k));
  const of = (k: BucketKey): Routed[] => routed.filter((x) => x.bucket === k);
  /* W-108c: the plan of each routed mutual-fund holding, read with the Direct table weightedRows reads (the first Direct
     table of the fund-return sources; without fund-return sources, MF_DIRECT: the same object, performance-sources.ts);
     W-150: the Regular list reads its Direct-plan holdings with the same table */
  const firstDirect = opts.fundSources?.find((x) => x.plans.direct)?.plans.direct?.funds ?? s.MF_DIRECT ?? null;
  const directIndex = firstDirect ? twinIndexOf(firstDirect) : null;
  const directOnly = (key: string): boolean => inDirectListOnly(key, s.MF, firstDirect);
  /* W-150 amendment 2: the Regular list's blank rows are not the Direct list's names (a throwaway list) */
  const regular = present.map((k) => buildBucket(k, of(k), s, false, [], directIndex));
  const noDirectTwin: string[] = [];
  /* the Direct list exists only with a Direct block and at least one matched mutual fund (the live page's hasDirect);
     W-150 amendment 1: read from the routing, as a Regular-list row of a Direct holding may carry no figure */
  const anyMatchedMf = routed.some((x) => x.bucket.endsWith(' MF') && x.key !== null);
  /* CR-0016: or with the SIFs' Direct plans and at least one matched SIF that has one */
  const mfDirect = s.MF_DIRECT !== null && anyMatchedMf;
  const sifDirect = s.SIF_DIRECT ? routed.some((x) => x.bucket === 'SIF' && x.key !== null && directTwin(x.key, twinIndexOf(s.SIF_DIRECT!)) !== null) : false;
  const direct = mfDirect || sifDirect ? present.map((k) => ((s.MF_DIRECT && k.endsWith(' MF')) || (s.SIF_DIRECT && k === 'SIF') ? buildBucket(k, of(k), s, true, noDirectTwin) : regular.find((b) => b.key === k)!)) : null;
  const weighted = opts.fundSources ? weightedRows(holdings.filter(isIncluded), opts.fundSources, directOnly) : null;
  const planReads: Record<string, MfPlanRead> = {};
  for (const x of routed) if (x.bucket.endsWith(' MF')) planReads[x.h.id] = mfPlanRead(x.h, directIndex, directOnly);
  return { regular, direct, noDirectTwin, leftOut, weighted, planReads };
}
