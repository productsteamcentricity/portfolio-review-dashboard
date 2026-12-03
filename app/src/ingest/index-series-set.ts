// The index series set and its pack part (W-21; the owner's ruling "Keep private" of 3 Dec 2026; D-023, D-026; model
// in model/index-series.ts `IndexSeriesSet`). One typed set holds every index series the app may read under a fixed
// key (INDEX_SERIES_KEYS, below) with its data class (INDEX_SERIES_CLASS): the five Index TRI series are P, the CRISIL, REITs
// and InvITs and the two bullion series are C. engine/drawdown-map.ts takes its series from a set.
//
// The set is carried as one JSON part, `index_series.json`, in the form of the MF Screener pack's data files
// (contract `pr-datapack-v1` §5 as ingest/screener-pack/ reads it): a header object and `records` keyed by id, field
// names with the contract's unit suffixes (`*_date` an ISO date, `*_count` a whole number). Two routes:
// - 'pack': the analyst's monthly data pack carries the part (the private route for class C, as D-026 point 2 keeps
//   the Screener pack out of public pages); the header carries the pack's `contract_version` and `cycle_date`, which
//   must match the pack being read;
// - 'public': the same part with no pack header, for class P series only (the five Index TRI series, if the monthly
//   build is chosen to carry them; not decided here). A class C series in a public part is refused, on writing and
//   on reading.
// Carrying the part in the pack needs a contract change (the pack reader stores only the contract's files; see the
// W-21 report, "Contract changes"); nothing here changes the pack reader, its builder or its content guard.
//
// The reader is as strict as the file readers (ingest/index-series-files.ts): every field named and typed, no field
// outside the form, every series a known key with its own class, points in ascending days, one per day, levels
// finite and above zero, none after the as-on date, at least one point, and the counts and first and last dates the
// part states equal to its points. Any fault refuses the whole part (IndexSeriesPartError, naming the series and the
// point), never a part of it. Messages name no level and carry no currency or price word. Pure: no global, no clock.

import { CONTRACT_VERSION } from './screener-pack/contract.ts';
import { isIsoDate, isRecord } from './screener-pack/schema.ts';
import { dayToIso, ymdToDay } from '../engine/dates.ts';
import type { DayNumber } from '../model/value.ts';
import type { IndexPoint, IndexSeriesDataClass, IndexSeriesKey, IndexSeriesSet } from '../model/index-series.ts';

/** Every index series key, in the order a part writes them. */
export const INDEX_SERIES_KEYS: readonly IndexSeriesKey[] = [
  'NIFTY_50_TRI',
  'NIFTY_100_TRI',
  'NIFTY_500_TRI',
  'NIFTY_MIDCAP_150_TRI',
  'NIFTY_SMALLCAP_250_TRI',
  'CRISIL_10Y_GILT',
  'CRISIL_COMPOSITE_BOND',
  'CRISIL_HYBRID_50_50_MODERATE',
  'NIFTY_REITS_INVITS',
  'GOLD',
  'SILVER',
];

/** The data class of each series: the five Index TRI series P (D-023); the rest C (owner, 3 Dec 2026, "Keep private"). */
export const INDEX_SERIES_CLASS: Readonly<Record<IndexSeriesKey, IndexSeriesDataClass>> = {
  NIFTY_50_TRI: 'P',
  NIFTY_100_TRI: 'P',
  NIFTY_500_TRI: 'P',
  NIFTY_MIDCAP_150_TRI: 'P',
  NIFTY_SMALLCAP_250_TRI: 'P',
  CRISIL_10Y_GILT: 'C',
  CRISIL_COMPOSITE_BOND: 'C',
  CRISIL_HYBRID_50_50_MODERATE: 'C',
  NIFTY_REITS_INVITS: 'C',
  GOLD: 'C',
  SILVER: 'C',
};

/** The part's file name inside a pack, in the pack's own naming (snake case, `.json`). */
export const INDEX_SERIES_PART_FILE = 'index_series.json';
/** The part's own name and form version, written in its header. */
export const INDEX_SERIES_PART = 'index_series';
export const INDEX_SERIES_PART_VERSION = 1;

export type IndexSeriesRoute = 'pack' | 'public';

/** One series in the part. */
export type IndexSeriesPartRecord = {
  series_id: IndexSeriesKey;
  data_class: IndexSeriesDataClass;
  first_date: string;
  last_date: string;
  points_count: number;
  points: Array<{ point_date: string; level: number }>;
};

/** The part as JSON. `contract_version` and `cycle_date` are present on the 'pack' route only. */
export type IndexSeriesPart = {
  contract_version?: string;
  cycle_date?: string;
  part: typeof INDEX_SERIES_PART;
  part_version: typeof INDEX_SERIES_PART_VERSION;
  as_on_date: string;
  records: Partial<Record<IndexSeriesKey, IndexSeriesPartRecord>>;
};

export type IndexSeriesPartErrorReason =
  | 'not-an-object'
  | 'wrong-part'
  | 'wrong-contract'
  | 'wrong-cycle'
  | 'pack-header-in-public'
  | 'bad-as-on'
  | 'as-on-after-cycle'
  | 'bad-date'
  | 'extra-field'
  | 'missing-field'
  | 'records-not-keyed'
  | 'unknown-series'
  | 'private-series-in-public'
  | 'id-mismatch'
  | 'wrong-class'
  | 'no-points'
  | 'bad-point'
  | 'not-ascending'
  | 'after-as-on'
  | 'count-mismatch'
  | 'ends-mismatch';

/** Every message the part reader and writer can give (`where` names the series, the point or the header field). */
export const PART_ERROR_TEXT: Readonly<Record<IndexSeriesPartErrorReason, (where: string) => string>> = {
  'not-an-object': (w) => `${w} is not an object`,
  'wrong-part': () => `the file is not an index series part of version ${INDEX_SERIES_PART_VERSION}`,
  'wrong-contract': () => 'the part is not written for the data pack contract this app reads',
  'wrong-cycle': () => 'the part is for another cycle than the data pack carrying it',
  'pack-header-in-public': () => 'a public part carries a data pack header',
  'bad-as-on': () => 'the part has no valid as-on date',
  'as-on-after-cycle': () => 'the as-on date of the part is later than the cycle date of the data pack carrying it',
  'bad-date': (w) => `${w} has a date that is not a real calendar day`,
  'extra-field': (w) => `${w} carries a field outside the index series form`,
  'missing-field': (w) => `${w} lacks a required field, or a field has the wrong type`,
  'records-not-keyed': () => 'the part\'s records are not an object keyed by series',
  'unknown-series': (w) => `${w} is not a series this app knows`,
  'private-series-in-public': (w) => `${w} is private (class C) and is never carried by a public part`,
  'id-mismatch': (w) => `${w} names another series inside it`,
  'wrong-class': (w) => `${w} states a data class other than its own`,
  'no-points': (w) => `${w} has no point`,
  'bad-point': (w) => `${w} has no valid date or no level that is a number above zero`,
  'not-ascending': (w) => `${w} is not later than the point before it: points run in ascending days, one per day`,
  'after-as-on': (w) => `${w} is after the part's as-on date`,
  'count-mismatch': (w) => `${w} states a count of points other than it holds`,
  'ends-mismatch': (w) => `${w} states a first or last date other than its points'`,
};

export class IndexSeriesPartError extends Error {
  readonly reason: IndexSeriesPartErrorReason;
  constructor(reason: IndexSeriesPartErrorReason, where = 'the part') {
    super(PART_ERROR_TEXT[reason](where));
    this.name = 'IndexSeriesPartError';
    this.reason = reason;
  }
}

const KNOWN: ReadonlySet<string> = new Set(INDEX_SERIES_KEYS);
const isKey = (k: string): k is IndexSeriesKey => KNOWN.has(k);
const isoToDay = (iso: string): DayNumber => ymdToDay(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10)))!;

/** Refuses points that are not ascending days, one per day, finite levels above zero, none after `asOn`, at least one. */
function checkPoints(points: readonly IndexPoint[], asOn: DayNumber, key: string): void {
  if (points.length === 0) throw new IndexSeriesPartError('no-points', `series ${key}`);
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const where = `point ${i + 1} of series ${key}`;
    if (!Number.isInteger(p.day) || typeof p.level !== 'number' || !Number.isFinite(p.level) || !(p.level > 0)) throw new IndexSeriesPartError('bad-point', where);
    if (i > 0 && p.day <= points[i - 1]!.day) throw new IndexSeriesPartError('not-ascending', where);
    if (p.day > asOn) throw new IndexSeriesPartError('after-as-on', where);
  }
}

/**
 * A checked set from series already read (for example `readIndexFile(...).points`): every key known, every series as
 * the set requires. Throws IndexSeriesPartError.
 */
export function makeIndexSeriesSet(asOn: DayNumber, series: Partial<Record<string, readonly IndexPoint[]>>): IndexSeriesSet {
  if (!Number.isInteger(asOn)) throw new IndexSeriesPartError('bad-as-on');
  const out: IndexSeriesSet = { asOn, series: {} };
  for (const [key, points] of Object.entries(series)) {
    if (points === undefined) continue;
    if (!isKey(key)) throw new IndexSeriesPartError('unknown-series', `series ${key}`);
    checkPoints(points, asOn, key);
    out.series[key] = points.map((p) => ({ day: p.day, level: p.level }));
  }
  return out;
}

/**
 * The part for a set. 'pack' needs the pack's cycle date (ISO) and writes the pack header; 'public' refuses any
 * class C series. Keys are written in INDEX_SERIES_KEYS order.
 */
export function writeIndexSeriesPart(set: IndexSeriesSet, route: 'pack', cycle: string): IndexSeriesPart;
export function writeIndexSeriesPart(set: IndexSeriesSet, route: 'public'): IndexSeriesPart;
export function writeIndexSeriesPart(set: IndexSeriesSet, route: IndexSeriesRoute, cycle?: string): IndexSeriesPart {
  const checked = makeIndexSeriesSet(set.asOn, set.series);
  const part: IndexSeriesPart = { part: INDEX_SERIES_PART, part_version: INDEX_SERIES_PART_VERSION, as_on_date: dayToIso(set.asOn), records: {} };
  if (route === 'pack') {
    if (!isIsoDate(cycle)) throw new IndexSeriesPartError('wrong-cycle');
    if (set.asOn > isoToDay(cycle)) throw new IndexSeriesPartError('as-on-after-cycle');
    Object.assign(part, { contract_version: CONTRACT_VERSION, cycle_date: cycle });
  }
  for (const key of INDEX_SERIES_KEYS) {
    const points = checked.series[key];
    if (!points) continue;
    if (route === 'public' && INDEX_SERIES_CLASS[key] !== 'P') throw new IndexSeriesPartError('private-series-in-public', `series ${key}`);
    part.records[key] = {
      series_id: key,
      data_class: INDEX_SERIES_CLASS[key],
      first_date: dayToIso(points[0]!.day),
      last_date: dayToIso(points.at(-1)!.day),
      points_count: points.length,
      points: points.map((p) => ({ point_date: dayToIso(p.day), level: p.level })),
    };
  }
  return part;
}

const HEADER_FIELDS: Readonly<Record<IndexSeriesRoute, readonly string[]>> = {
  pack: ['contract_version', 'cycle_date', 'part', 'part_version', 'as_on_date', 'records'],
  public: ['part', 'part_version', 'as_on_date', 'records'],
};
const RECORD_FIELDS = ['series_id', 'data_class', 'first_date', 'last_date', 'points_count', 'points'] as const;
const POINT_FIELDS = ['point_date', 'level'] as const;

function exactFields(v: Record<string, unknown>, fields: readonly string[], where: string): void {
  for (const k of Object.keys(v)) if (!fields.includes(k)) throw new IndexSeriesPartError('extra-field', where);
  for (const f of fields) if (!(f in v)) throw new IndexSeriesPartError('missing-field', where);
}

/**
 * Reads a part (parsed JSON) back into a set. 'pack': the header must carry this app's contract version and the cycle
 * of the pack being read; 'public': no pack header, and class P series only. Throws IndexSeriesPartError.
 */
export function readIndexSeriesPart(raw: unknown, route: 'pack', cycle: string): IndexSeriesSet;
export function readIndexSeriesPart(raw: unknown, route: 'public'): IndexSeriesSet;
export function readIndexSeriesPart(raw: unknown, route: IndexSeriesRoute, cycle?: string): IndexSeriesSet {
  if (!isRecord(raw)) throw new IndexSeriesPartError('not-an-object', 'the part');
  if (raw.part !== INDEX_SERIES_PART || raw.part_version !== INDEX_SERIES_PART_VERSION) throw new IndexSeriesPartError('wrong-part');
  if (route === 'public' && ('contract_version' in raw || 'cycle_date' in raw)) throw new IndexSeriesPartError('pack-header-in-public');
  if (route === 'pack') {
    if (raw.contract_version !== CONTRACT_VERSION) throw new IndexSeriesPartError('wrong-contract');
    if (!isIsoDate(cycle) || raw.cycle_date !== cycle) throw new IndexSeriesPartError('wrong-cycle');
  }
  exactFields(raw, HEADER_FIELDS[route], 'the part');
  if (!isIsoDate(raw.as_on_date)) throw new IndexSeriesPartError('bad-as-on');
  const asOn = isoToDay(raw.as_on_date);
  // The as-on date is no later than the pack's cycle date. A bound against today needs a clock, which this module does
  // not have, so it is left to the caller.
  if (route === 'pack' && asOn > isoToDay(cycle!)) throw new IndexSeriesPartError('as-on-after-cycle');
  if (!isRecord(raw.records)) throw new IndexSeriesPartError('records-not-keyed');
  const set: IndexSeriesSet = { asOn, series: {} };
  for (const [key, rec] of Object.entries(raw.records)) {
    const where = `series ${key}`;
    if (!isKey(key)) throw new IndexSeriesPartError('unknown-series', where);
    if (route === 'public' && INDEX_SERIES_CLASS[key] !== 'P') throw new IndexSeriesPartError('private-series-in-public', where);
    if (!isRecord(rec)) throw new IndexSeriesPartError('not-an-object', where);
    exactFields(rec, RECORD_FIELDS, where);
    if (rec.series_id !== key) throw new IndexSeriesPartError('id-mismatch', where);
    if (rec.data_class !== INDEX_SERIES_CLASS[key]) throw new IndexSeriesPartError('wrong-class', where);
    for (const f of [rec.first_date, rec.last_date]) {
      if (typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !isIsoDate(f)) throw new IndexSeriesPartError('bad-date', where);
    }
    if (!isIsoDate(rec.first_date) || !isIsoDate(rec.last_date) || !Number.isInteger(rec.points_count) || !Array.isArray(rec.points)) {
      throw new IndexSeriesPartError('missing-field', where);
    }
    const points: IndexPoint[] = rec.points.map((p: unknown, i: number) => {
      const at = `point ${i + 1} of series ${key}`;
      if (!isRecord(p)) throw new IndexSeriesPartError('bad-point', at);
      exactFields(p, POINT_FIELDS, at);
      if (!isIsoDate(p.point_date) || typeof p.level !== 'number') throw new IndexSeriesPartError('bad-point', at);
      return { day: isoToDay(p.point_date), level: p.level };
    });
    checkPoints(points, asOn, key);
    if (rec.points_count !== points.length) throw new IndexSeriesPartError('count-mismatch', where);
    if (isoToDay(rec.first_date) !== points[0]!.day || isoToDay(rec.last_date) !== points.at(-1)!.day) throw new IndexSeriesPartError('ends-mismatch', where);
    set.series[key] = points;
  }
  return set;
}
