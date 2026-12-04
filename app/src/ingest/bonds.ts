// The direct-bonds reader: the bonds / NCDs a client holds directly, as debt look-through records marked as the analyst's
// own upload (parity row E-10, upload U-12, source DS-C4; audit NEW-10, KI-056, KI-023). Plan M2.3 piece A13. Not wired to
// any screen; the look-through provider already offers a record marked `uploaded: true` before the embedded ones.
//
// Two layouts, told apart STRICTLY (NEW-10: the live page took any header containing "instrument", "rating" and "issuer",
// so a vendor Debt Analytics file, whose header holds "Instrument YTM (%)", was read as the simple sheet and all 486
// schemes were overwritten with nonsense):
//   1. the simple layout: the first heading starts with "instrument" and the second contains "allocation"; Rating and
//      Issuer are then found by heading name. One row = one tranche; rows of one Instrument Name are summed and the
//      shares worked out against their total. Rules from parseAdditionalDebt (09_parsers.js:255-276), with the listed
//      differences: the issuer goes through parseIssuer (E-10; the live page kept the cell as written); a rating label that
//      is not rating-like REFUSES the file (NEW-10 fix; the live page bucketed anything); a blank % Allocation is read as
//      100 only for an instrument with a single row (the live page's rule, kept as a default awaiting the owner; the
//      report counts them), while a blank among
//      several rows, text that is not a number, and 0 or below are skipped and counted (the live page turned all of them
//      into 100); a blank rating is "Unrated", a placeholder (NA, -, nil) is Unrated or, for a cash issuer, Cash & Equivalent;
//   2. the vendor Debt Analytics layout (headings Scheme Name, Company Name, ...): read by readDebtAnalytics, the reader the
//      monthly refresh uses, so the figures equal the embedded data (NEW-10).
// Anything else is refused with the formats looked for. A rating label keeps its agency prefix as written ("CRISIL AAA"):
// the rating map reads it (KI-023); no mapping is made here. Names are never joined; spellings that differ only in case,
// spacing or punctuation are listed in the report.

import { parseIssuer, ratingBucket, readDebtAnalytics, locateAnalytics, type DebtLookThrough } from './vendor/analytics.ts';
import { clean, num, r4, type Aoa } from './vendor/cells.ts';
import { headingKey, isClientUploadError, nearNameGroups, readClientSheets, type ClientSheetJS, type ClientUploadError } from './client-workbook.ts';
import { sha256Hex } from '../services/sha256.ts';

/** One instrument (simple layout) or scheme (vendor layout). In the simple layout `weight` is the SUM of the typed
 * % Allocation values (0.6 and 0.4 give 1, 60 and 40 give 100): it is NOT normalised to a percent and is not a share of
 * anything, so a caller must not use it as a share without a check of its own. The rating and issuer shares are
 * normalised against that sum. */
export type BondRecord = DebtLookThrough & { uploaded: true };

export type BondSkipReason = 'no-instrument-name' | 'allocation-not-a-number' | 'allocation-zero-or-negative' | 'allocation-blank-among-several-rows';
export const BOND_SKIP_TEXT: Readonly<Record<BondSkipReason, string>> = {
  'no-instrument-name': 'no Instrument Name', 'allocation-not-a-number': '% Allocation is text that is not a number',
  'allocation-zero-or-negative': '% Allocation zero or below', 'allocation-blank-among-several-rows': '% Allocation blank on one of several rows of the instrument',
};

export type BondsReport = {
  layout: 'simple' | 'vendor';
  /** Records returned: instruments (simple) or schemes (vendor). */
  recordsRead: number;
  /** Simple layout: rows used. Vendor layout: not counted by the shared reader (null). */
  rowsRead: number | null;
  rowsSkipped: Record<BondSkipReason, number> | null;
  /** Simple layout: instruments whose single row had a blank % Allocation, read as 100 (the live page's rule, kept as a
   * default awaiting the owner, like skipping a blank among several rows). */
  blankAllocationRead100: number;
  nearNames: string[][];
};

export type BondsRead = { ok: true; records: Record<string, BondRecord>; report: BondsReport } | { ok: false; kind: 'layout' | 'ratings'; reason: string; detail?: string[] };

/** The formats looked for, named in a refusal. */
export const BONDS_FORMATS_TEXT = 'the simple bonds sheet (first heading starting "Instrument", second containing "Allocation", then "Rating" and "Issuer") or the vendor Debt Analytics sheet (headings Scheme Name, Company Name, In/Out, Holding(%), Sector, Asset, Rating, Rate Basket, Issuer Name, SEBI MCAP Type)';

const NO_RATING = ['', 'NA', 'N/A', '-', '#N/A', 'NIL', 'NONE']; // the placeholders ratingBucket also treats as no rating
const AGENCY = /^\[?(?:CRISIL|ICRA|CARE(?:\s*EDGE)?|INDIA\s*RATINGS|IND|BRICKWORK|BWR|ACUITE|SMERA|FITCH|S&P|MOODY'?S)\]?\s*[-:]?\s*/i;
const GRADE = /^(?:(?:AAA|AA|A|BBB|BB|B|C|D)\s*[+-]?|A[1-4]\s*\+?|P[1-4])(?:\s*\((?:CE|SO|IND)\))?$/i;
const OUTLOOK = /\s*\/\s*(?:STABLE|POSITIVE|NEGATIVE|DEVELOPING)$/i;
const LABELS = new Set(['SOV', 'SOVEREIGN', 'UNRATED', 'NOT RATED', 'CASH & EQUIVALENT', 'DERIVATIVES', 'MUTUAL FUND UNITS', 'REITS & INVITS', 'DEPOSITS', 'EQUITY', 'ADR/GDR', 'RIGHTS', 'GOLD', 'SILVER']);

/** True when a rating label looks like a rating: a grade (AAA, AA+, A1+, BBB-, D...) with an optional agency prefix, an
 * optional outlook after a slash (/Stable, /Positive, /Negative, /Developing) and an optional suffix in brackets (CE, SO,
 * IND), or one of the labels the vendor files use (SOV, Unrated, Not Rated, Cash & Equivalent...). Text after the grade
 * that is none of those (a name in brackets, free words) is not a rating. Still NOT accepted, for the owner to decide: NR,
 * GOI, IVR / Infomerics, "Provisional ..." and PR1+ style labels. The rating map, not this test, says where a label belongs; this only keeps a name, a number or a
 * stray date out of the rating mix (default awaiting the owner: the agency list and the label list). */
export function isRatingLike(label: unknown): boolean {
  const t = String(label ?? '').replace(/\s+/g, ' ').trim();
  if (t === '') return false;
  if (LABELS.has(t.toUpperCase())) return true;
  return GRADE.test(t.replace(AGENCY, '').replace(OUTLOOK, ''));
}

const zero = (): Record<BondSkipReason, number> => ({ 'no-instrument-name': 0, 'allocation-not-a-number': 0, 'allocation-zero-or-negative': 0, 'allocation-blank-among-several-rows': 0 });

/** Which layout a sheet is, by its first non-blank row (within the first 20 rows). */
function simpleHeader(rows: Aoa): { h: number; rating: number; issuer: number } | { missing: string[] } | null {
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const r = rows[i] ?? [];
    if (r.every((x) => clean(x) === '')) continue;
    if (!(headingKey(r[0]).startsWith('instrument') && headingKey(r[1]).includes('allocation'))) return null;
    const find = (word: string): number => r.findIndex((x, j) => j > 1 && headingKey(x).includes(word));
    const rating = find('rating'), issuer = find('issuer');
    const missing = [rating < 0 ? 'Rating' : '', issuer < 0 ? 'Issuer' : ''].filter(Boolean);
    return missing.length ? { missing } : { h: i, rating, issuer };
  }
  return null;
}

/** Reads one sheet's rows in either layout. */
export function readBonds(rows: Aoa): BondsRead {
  const sh = simpleHeader(rows);
  if (sh && 'missing' in sh) return { ok: false, kind: 'layout', reason: 'the simple bonds sheet has no heading for: ' + sh.missing.join(', ') };
  if (sh) return readSimple(rows, sh);
  const a = locateAnalytics(rows);
  if (a.ok) {
    const d = readDebtAnalytics(rows);
    if (!d.ok) return { ok: false, kind: 'layout', reason: d.reason };
    const records: Record<string, BondRecord> = Object.create(null);
    for (const k of Object.keys(d.schemes)) records[k] = { ...(d.schemes[k] as DebtLookThrough), uploaded: true };
    const names = Object.keys(records);
    if (names.length === 0) return { ok: false, kind: 'layout', reason: 'the Debt Analytics sheet has no scheme with a holding' };
    return { ok: true, records, report: { layout: 'vendor', recordsRead: names.length, rowsRead: null, rowsSkipped: null, blankAllocationRead100: 0, nearNames: nearNameGroups(names) } };
  }
  const look = a.reason.startsWith('heading missing') ? ' (it has a "Scheme Name" heading but ' + a.reason + ')' : '';
  return { ok: false, kind: 'layout', reason: 'not a bonds file: looked for ' + BONDS_FORMATS_TEXT + look };
}

type Tranche = { row: number; pct: number | null; rating: string; issuer: string };

function readSimple(rows: Aoa, sh: { h: number; rating: number; issuer: number }): BondsRead {
  const skipped = zero();
  const by = new Map<string, Tranche[]>();
  const bad: Array<{ row: number; label: string }> = [];
  for (let i = sh.h + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (r.every((x) => clean(x) === '')) continue;
    const nm = clean(r[0]);
    if (!nm) { skipped['no-instrument-name']++; continue; }
    const cell = r[1];
    const blank = cell == null || clean(cell) === '';
    const pct = blank ? null : num(cell);
    if (!blank && pct == null) { skipped['allocation-not-a-number']++; continue; }
    if (pct != null && pct <= 0) { skipped['allocation-zero-or-negative']++; continue; }
    const rating = clean(r[sh.rating]);
    if (rating && !NO_RATING.includes(rating.toUpperCase()) && !isRatingLike(rating)) { bad.push({ row: i + 1, label: rating }); continue; }
    const list = by.get(nm);
    const t: Tranche = { row: i + 1, pct, rating, issuer: clean(r[sh.issuer]) };
    if (list) list.push(t); else by.set(nm, [t]);
  }
  if (bad.length) {
    return {
      ok: false, kind: 'ratings',
      reason: `${bad.length} row(s) have a Rating that is not a rating (a grade such as AAA or AA+, with or without the agency, or SOV or Unrated); the file is refused, nothing is read`,
      detail: bad.slice(0, 10).map((b) => `row ${b.row}: "${b.label}"`),
    };
  }
  const records: Record<string, BondRecord> = Object.create(null);
  let rowsRead = 0, blank100 = 0;
  for (const [nm, list] of by) {
    const usable = list.filter((t) => {
      if (t.pct != null) return true;
      // default awaiting the owner: a blank allocation is 100 for a one-row instrument and skipped among several rows
      if (list.length === 1) return true;
      skipped['allocation-blank-among-several-rows']++;
      return false;
    });
    if (usable.length === 0) continue;
    const rating = new Map<string, number>();
    const issuer = new Map<string, number>();
    let total = 0;
    for (const t of usable) {
      let p = t.pct;
      if (p == null) { p = 100; blank100++; }
      const bucket = ratingBucket('', t.rating || 'Unrated', t.issuer);
      const iss = parseIssuer(t.issuer || nm);
      rating.set(bucket, (rating.get(bucket) ?? 0) + p);
      issuer.set(iss, (issuer.get(iss) ?? 0) + p);
      total += p;
    }
    const share = (m: Map<string, number>): Record<string, number> => {
      const o: Record<string, number> = Object.create(null);
      for (const [k, v] of m) o[k] = r4((v / total) * 100) as number;
      return o;
    };
    const top = new Map([...issuer].sort((x, y) => y[1] - x[1]).slice(0, 30));
    records[nm] = { sector: Object.create(null), rating: share(rating), issuer: share(top), weight: r4(total) as number, uploaded: true };
    rowsRead += usable.length;
  }
  const names = Object.keys(records);
  if (names.length === 0) return { ok: false, kind: 'layout', reason: 'the simple bonds sheet has no instrument with a usable % Allocation' };
  return { ok: true, records, report: { layout: 'simple', recordsRead: names.length, rowsRead, rowsSkipped: skipped, blankAllocationRead100: blank100, nearNames: nearNameGroups(by.keys()) } };
}

export type LoadedBonds = { fileName: string; bytes: number; sha256: string; sheet: string; records: Record<string, BondRecord>; report: BondsReport };

/** Reads one bonds workbook: the first sheet that is either layout. Refused, with the reason and nothing kept, when it is
 * not a workbook, breaks a limit, has neither layout, or has a Rating that is not a rating. The messages carry no file
 * name and no instrument name. */
export function loadBonds(bytes: Uint8Array, fileName: string, xlsx: ClientSheetJS): LoadedBonds | ClientUploadError {
  const got = readClientSheets(bytes, xlsx);
  if (isClientUploadError(got)) return got;
  let firstFailure = '';
  for (const s of got.sheets) {
    const read = readBonds(s.rows);
    if (read.ok) return { fileName, bytes: bytes.length, sha256: sha256Hex(bytes), sheet: s.name, records: read.records, report: read.report };
    if (read.kind === 'ratings') return { refused: true, reason: 'unusable-ratings', message: read.reason, ...(read.detail ? { detail: read.detail } : {}) };
    firstFailure ||= read.reason;
  }
  return { refused: true, reason: 'not-this-layout', message: firstFailure || 'the workbook has no sheet' };
}
