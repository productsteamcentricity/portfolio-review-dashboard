// Index series and the index-data import record (contract I-44; architecture §6.3 "Index", §7 `ingest/index-series.ts`,
// `engine/drawdown.ts`, §8 "Drawdown comparison"; docs/DATA_DICTIONARY.md §6 `drawdown.*`, §7; PRD R-AN-11, R-MU-1;
// parity rows E-149; data source DS-H3; D-023 point 2 and its addendum of 22 Oct 2026). Types only.
//
// The index data is the five Index TRI files the owner supplies each month in the month's `Index TRI` folder (Nifty
// 50, Nifty 100, Nifty 500, Nifty Midcap 150, Nifty Smallcap 250): rows of index name, date and total return index
// value per the data-source survey, columns confirmed on the first files read. Produced by ingest/index-series.ts
// (M11a: the `index_data` role, into data/refdata/index-series.json); consumed by engine/drawdown.ts (M12a: maximum
// drawdown, peak, trough and recovery per index and for a blend). Index data is publishable (class P, D-023); it is
// never the client portfolio's history.

import type { DayNumber, Value } from './value.ts';
import type { Id, SourceFileId } from './ids.ts';
import type { RowRef, SheetAttempt } from './source.ts';
import type { ValidationResult } from './validation.ts';
import type { AuditEntry } from './audit.ts';

/**
 * The canonical index id (architecture §6.3), upper case with underscores, for example "NIFTY_500_TRI". The same id
 * keys the index's benchmark rows and its series; it is set from the index name in the file through a fixed table,
 * never inferred from a file name.
 */
export type IndexId = Id<'index'>;

/** One point of a series: the total return index level on a calendar day (unrounded, above zero). */
export type IndexPoint = { day: DayNumber; level: number };

/**
 * One index's total-return series. Points are in ascending day order, one per day; a row without a readable date or
 * a positive level is skipped by the reader with a reason (`IndexSkippedRow`), never filled, so every point is a
 * value.
 */
export type IndexSeries = {
  id: IndexId;
  /** The index name as the file writes it, for example "Nifty 500 TRI". */
  name: string;
  /** The file the points come from (SHA-256); a series built from several monthly files names each. */
  sources: SourceFileId[];
  /** Daily rows as supplied, or month-end points; the frequency the drawdown uses is fixed in M12. */
  frequency: 'daily' | 'month-end';
  points: IndexPoint[];
  /**
   * The last point's day. STALE DATA when it is more than 45 days before the review's as-on date (the freshness rule
   * of the index-data role, data-source inventory); history is never stale.
   */
  asOn: Value<DayNumber>;
};

/** Index-data columns: the index name, the date and the total return index level. */
export type IndexField = 'index' | 'date' | 'level';

export type IndexColumnUse = { field: IndexField; header: string; column: number };

/** Why a row of an index file did not become a point (never dropped silently). */
export type IndexSkipReason =
  | 'blank-row'
  | 'repeated-header'
  | 'unknown-index'
  | 'unreadable-date'
  | 'invalid-level'
  | 'duplicate-day';

export type IndexSkippedRow = {
  at: RowRef;
  reason: IndexSkipReason;
  /** The first text in the row (at most 60 characters). */
  label: string | null;
};

/** One index file as read (ingest/index-series.ts, M11a). */
export type IndexSeriesImport = {
  /** For example "index-series@1". */
  parserVersion: string;
  sourceId: SourceFileId;
  /** The sheet read and its 1-based header row; null when no sheet has a header the reader accepts. */
  sheet: { name: string; headerRow: number } | null;
  sheets: SheetAttempt[];
  columns: IndexColumnUse[];
  /** One series per index found in the file, in order of first appearance. */
  series: IndexSeries[];
  skipped: IndexSkippedRow[];
  issues: ValidationResult[];
  audit: AuditEntry[];
  counts: { dataRows: number; points: number; skipped: Record<IndexSkipReason, number> };
};

// The drawdown index files of the owner's rulings of 3 Dec 2026 (W-13, W-21; ingest/index-series-files.ts). Two
// layouts:
// - 'index-table': columns Index Name | PR Prices | TR Prices | Effective Date (the NSE Indices and CRISIL downloads);
// - 'daily-history': a Date column, the level column and five more (the gold and silver histories).
// Both list the newest day first; the reader returns ascending days. The header names of the files
// (`IndexFileColumn`) are internal identifiers: they are matched against the file and never reach a user (W-21 S3;
// tests/unit/engine/drawdown-wording.test.ts proves it).

export type IndexFileLayout = 'index-table' | 'daily-history';
/** The column whose values become levels, by its header in the file: chosen by the caller, never guessed. Internal. */
export type IndexFileColumn = 'PR Prices' | 'TR Prices' | 'Price';

/** Why a row of a drawdown index file did not become a point (counted, never dropped silently). */
export type IndexFileSkipReason =
  | 'blank-row'
  | 'repeated-header'
  | 'no-index-name'
  /** A blank, a placeholder or a zero in the column read: no value, never a level. */
  | 'no-value'
  | 'invalid-level'
  /** An empty or placeholder date cell. A date written as text that cannot be read without guessing refuses the file. */
  | 'unreadable-date'
  /** A day after the review's as-on date: never used. */
  | 'after-as-on'
  | 'duplicate-day';

/**
 * One drawdown index file as read. The sheet is named by its position only (a sheet name can carry a currency code,
 * which no output may show); no cell text other than the index name is kept, and no column header.
 */
export type IndexFileRead = {
  /** For example "index-series-files@2". */
  parserVersion: string;
  layout: IndexFileLayout;
  /** 1-based position of the sheet read, and of its header row. */
  sheetPosition: number;
  headerRow: number;
  /** 'index-table' only: the Index Name of every data row (one index per file); null for 'daily-history'. */
  indexName: string | null;
  /** Ascending days, one per day, levels above zero, none after the as-on date; never empty. */
  points: IndexPoint[];
  /** Holes: consecutive points more than GAP_DAYS calendar days apart (reported, never filled). */
  gaps: Array<{ after: DayNumber; before: DayNumber }>;
  /** 1-based sheet rows that did not become points. */
  skipped: Array<{ row: number; reason: IndexFileSkipReason }>;
  counts: { dataRows: number; points: number; skipped: Record<IndexFileSkipReason, number> };
};

// ---- the index series set (W-21; the owner's ruling "Keep private" of 3 Dec 2026; D-023, D-026) ------------------
// Every index series the app may read, under one fixed key, with its data class:
// - P publishable: the five Index TRI files (DS-H3; D-023 point 2 and its addendum);
// - C private: the CRISIL indices, the Nifty REITs & InvITs index and the two bullion series. The owner ruled on
//   3 Dec 2026 "Keep private": they are never in the public page or the public repository; the analyst's monthly data
//   pack carries them and the app reads them when the pack is loaded, as the MF Screener pack (D-026 point 2).
// A set is ingest/index-series-set.ts's output and engine/drawdown-map.ts's input.

export const INDEX_SERIES_KEYS = [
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
] as const;
export type IndexSeriesKey = (typeof INDEX_SERIES_KEYS)[number];

/** P: may be published; C: private, carried only by the analyst's data pack (owner, 3 Dec 2026, "Keep private"). */
export type IndexSeriesDataClass = 'P' | 'C';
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

/**
 * A set of index series as of one day: each series' points are ascending days, one per day, levels above zero and
 * finite, none after `asOn`, at least one point. A key absent from `series` is a series not supplied.
 */
export type IndexSeriesSet = {
  asOn: DayNumber;
  series: Partial<Record<IndexSeriesKey, readonly IndexPoint[]>>;
};
