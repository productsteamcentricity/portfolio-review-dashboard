// The client PMS/AIF statement (SOA look-through) reader: the holdings of a client's PMS or AIF schemes, grouped by
// scheme, in the equity look-through shape and marked as the analyst's own upload (parity row E-09, upload U-11, source
// DS-C3; audit NEW-31, KI-077; Q-80 a). Plan M2.3 piece A13. Not wired to any screen; the look-through provider already
// offers a record marked `uploaded: true` before the embedded ones, of the holding's own class (pcls).
//
// Layout (U-11), found by heading NAME in the first 20 rows, never by position: Product Category, Scheme Name,
// Company Name, Corrected Name, Holding(%), Sector, SEBI Mcap; ISIN is in the template too but the record shape has no
// place for it, so it is not required and not carried. The first column of a heading is read.
// Rules, from the live page's parseSOA (09_parsers.js:281-318) except where a difference is listed:
//   - the stock is the Corrected Name, else the Company Name; a row with neither, or a holding that is blank, not a number
//     or 0 or below, is skipped and counted by reason;
//   - cash (isCash on the stock name) goes to market cap "Others" and is left out of the sector mix and the stock list,
//     but counts in the scheme's total; the sector mix is shares of the total without cash (as the live page);
//   - Holding(%) is a percent or a fraction, and it is NEVER guessed (a weight goes straight into company exposure, so a
//     wrong unit would be 100 times out). Decided PER SCHEME (the live page decided once for the whole file), in this order:
//       1. a cell whose number format is a percent format holds a fraction (25 % is stored as 0.25): x100;
//       2. plain numbers: if any plain value of the scheme is above 1, the plain values are percent as typed;
//       3. plain values all at or below 1 that add to more than 1 (plus the rounding tolerance) are percent as typed, since
//          fractions cannot add to more than the whole (0.8 + 0.8 is 0.8 % and 0.8 %; 60 rows of 1.0 are 60 %);
//       4. plain values all at or below 1 that add to 1 or less (a single row of 1 included): the file cannot tell 25 % from
//          0.25 %. Owner's ruling of 4 Dec 2026 ("Read as fractions near 100% (Recommended)"): when the sum is within the
//          tolerance of 1 the plain values are read as FRACTIONS (x100) and the scheme is listed in the report
//          (readAsFractions); in every other case (0.3 + 0.3 adds to 0.6) the scheme is REFUSED: NOT returned, listed by name
//          with the reason, and no weight is read from it.
//     In a scheme with percent-formatted and plain cells (mixed) steps 2 and 3 judge the plain cells; step 4 judges the WHOLE
//     scheme: the formatted cells as their stored fractions (step 1) plus the plain values as typed must add to about 1, else
//     the scheme is refused (formatted 99 % + plain 1 adds to 1.99: refused, never a plain row 100 times out). The tolerance "about 1"
//     (PERCENT_TOLERANCE, half a point, edges included) is a default awaiting the owner; the refusal in step 4 is the owner's ruling. Rows adding to more than 100 % are returned as typed,
//     never rescaled, and listed in the report (overHundred). `scale` in the report says how each returned scheme was read;
//   - the class (NEW-31, KI-077) is the base file's substring rule on Product Category, upper-cased: contains PMS -> PMS, else
//     contains AIF -> AIF ("PMS - Discretionary", "pms", "AIF Cat III" all read). A scheme whose rows give no class, give two
//     classes, or give a category that is neither (a mutual fund, a SIF) is NOT returned: it is listed by name with the reason,
//     never merged and never read as MF;
//   - names are never joined: the scheme name is the cell's trimmed text, and names that differ only in case, spacing or
//     punctuation are listed in the report as near-names (Q-80 a: joined only through the product-bank pins).

import { isCash } from './vendor/analytics.ts';
import { clean, num, r4, type Aoa } from './vendor/cells.ts';
import { cellKey, headingKey, isClientUploadError, nearNameGroups, readClientSheets, type ClientSheetJS, type ClientUploadError, type PercentCells } from './client-workbook.ts';
import type { EquityLookThrough } from './vendor/analytics.ts';
import { sha256Hex } from '../services/sha256.ts';

export type SoaClass = 'PMS' | 'AIF';

/** One scheme's record: the equity look-through shape, marked as the analyst's upload, with its product class. */
export type SoaRecord = EquityLookThrough & { uploaded: true; pcls: SoaClass };

export const SOA_HEADINGS = {
  category: 'Product Category', scheme: 'Scheme Name', company: 'Company Name', corrected: 'Corrected Name',
  holding: 'Holding(%)', sector: 'Sector', mcap: 'SEBI Mcap',
} as const;

export type SoaSkipReason = 'no-scheme-name' | 'no-stock-name' | 'holding-missing-or-not-a-number' | 'holding-zero-or-negative';
export const SOA_SKIP_TEXT: Readonly<Record<SoaSkipReason, string>> = {
  'no-scheme-name': 'no scheme name', 'no-stock-name': 'no Corrected Name or Company Name',
  'holding-missing-or-not-a-number': 'Holding(%) blank or not a number', 'holding-zero-or-negative': 'Holding(%) zero or below',
};

export type SoaReport = {
  /** Schemes returned as records. */
  schemesRead: number;
  /** Rows used in a returned record. */
  rowsRead: number;
  /** Rows not used, by reason (rows of a scheme that is not returned are counted under its own entry, not here). */
  rowsSkipped: Record<SoaSkipReason, number>;
  /** How each returned scheme's Holding(%) was read: 'percent' (plain numbers as typed), 'fraction' (every cell
   * percent-formatted, or the plain cells read as fractions by step 4 of the unit rule; all x100) or 'mixed' (some cells
   * percent-formatted, the plain ones percent as typed). */
  scale: Record<string, 'percent' | 'fraction' | 'mixed'>;
  /** Returned schemes whose plain numbers (all at or below 1) were read as fractions by the owner's ruling of 4 Dec 2026,
   * because the rows of the whole scheme added to about 1 (so a screen can say "read as fractions: the rows add to 100%").
   * A scheme read as fractions only because its cells are percent-formatted is not listed. */
  readAsFractions: string[];
  /** Returned schemes whose holdings add to more than 100 % (beyond PERCENT_TOLERANCE): returned as typed, not rescaled. */
  overHundred: Array<{ scheme: string; total: number }>;
  /** Schemes not returned, with the reason. */
  unreadable: Array<{ scheme: string; reason: string }>;
  /** Spellings of what may be one scheme; not joined. */
  nearNames: string[][];
};

export type SoaRead = { ok: true; records: Record<string, SoaRecord>; report: SoaReport } | { ok: false; reason: string };

/** Rounding tolerance of the unit rule, in the fraction scale (0.005 = half a percentage point): in step 4 the scheme's rows
 * (formatted cells as fractions plus plain values) count as adding to "about 1" (plain values read as fractions) when the sum
 * is within this of 1, edges included; plain values add to more than the whole only beyond 1 + this (step 3); and a scheme is
 * listed as over 100 % only above 100 + 100 x this. Default awaiting the owner (the owner gave no number for "about 1"). */
export const PERCENT_TOLERANCE = 0.005;
// float noise only: 0.5 + 0.495 must count as 0.995. It also moves step 3's upper edge: 201 rows of 0.005 add to a float just
// over 1.005 (the true sum is exactly 1.005), which the base read as percent and this reads as fractions (W-50b, pinned by a test).
const EDGE = 1e-9;

/** The reason given for a scheme whose plain weights are all at or below 1 and do not add to about 1: they could be fractions
 * or percent, so the scheme is refused (the owner's ruling of 4 Dec 2026). */
export const SOA_AMBIGUOUS_TEXT = 'cannot tell whether the weights are fractions or percent: format the column as a percentage or type percent figures';

/** The class of one Product Category text by the base file's rule (engine/match/product-class.ts holdingClass): contains
 * PMS, else contains AIF. Null when it is neither. */
export function soaClassOf(category: unknown): SoaClass | null {
  const p = String(category ?? '').toUpperCase();
  if (p.includes('PMS')) return 'PMS';
  if (p.includes('AIF')) return 'AIF';
  return null;
}

type Locate = { ok: true; cols: Record<keyof typeof SOA_HEADINGS, number>; start: number } | { ok: false; reason: string };

function locate(rows: Aoa): Locate {
  let best: { h: number; first: Map<string, number> } | null = null;
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const first = new Map<string, number>();
    (rows[i] ?? []).forEach((c, j) => { const k = headingKey(c); if (k && !first.has(k)) first.set(k, j); });
    if (first.has('scheme name') && first.has('product category')) { best = { h: i, first }; break; }
    if (!best && first.has('scheme name')) best = { h: i, first };
  }
  if (!best) return { ok: false, reason: 'no row with the headings of the client statement ("Product Category", "Scheme Name") in the first 20 rows' };
  const cols = {} as Record<keyof typeof SOA_HEADINGS, number>;
  const missing: string[] = [];
  for (const [key, heading] of Object.entries(SOA_HEADINGS) as Array<[keyof typeof SOA_HEADINGS, string]>) {
    const j = best.first.get(headingKey(heading));
    if (j === undefined) missing.push(heading); else cols[key] = j;
  }
  if (missing.length) return { ok: false, reason: 'heading missing: ' + missing.join(', ') };
  return { ok: true, cols, start: best.h + 1 };
}

type Acc = {
  rows: Array<{ company: string; hold: number; pct: boolean; sector: string; mcap: string; cash: boolean }>;
  classes: Set<string>;
  skipped: Record<SoaSkipReason, number>;
};

const zero = (): Record<SoaSkipReason, number> => ({ 'no-scheme-name': 0, 'no-stock-name': 0, 'holding-missing-or-not-a-number': 0, 'holding-zero-or-negative': 0 });

/** Reads the client statement from a sheet's rows. `percentCells` are the cells (key "row,column", see cellKey) whose number
 * format is a percent format; without it every holding is a plain number. */
export function readSoaLookthrough(rows: Aoa, percentCells: PercentCells = new Set()): SoaRead {
  const loc = locate(rows);
  if (!loc.ok) return loc;
  const { cols: c } = loc;
  const by = new Map<string, Acc>();
  const stray = zero();
  for (let i = loc.start; i < rows.length; i++) {
    const r = rows[i] ?? [];
    if (r.every((x) => clean(x) === '')) continue;
    const scheme = clean(r[c.scheme]);
    if (!scheme) { stray['no-scheme-name']++; continue; }
    let a = by.get(scheme);
    if (!a) by.set(scheme, (a = { rows: [], classes: new Set(), skipped: zero() }));
    const cat = clean(r[c.category]);
    if (cat) a.classes.add(soaClassOf(cat) ?? 'other:' + cat);
    const company = clean(r[c.corrected]) || clean(r[c.company]);
    if (!company) { a.skipped['no-stock-name']++; continue; }
    const raw = r[c.holding];
    const hold = num(raw);
    if (hold == null) { a.skipped['holding-missing-or-not-a-number']++; continue; }
    if (hold <= 0) { a.skipped['holding-zero-or-negative']++; continue; }
    a.rows.push({ company, hold, pct: percentCells.has(cellKey(i, c.holding)), sector: clean(r[c.sector]) || 'Others', mcap: clean(r[c.mcap]) || 'Others', cash: isCash(company) });
  }

  const records: Record<string, SoaRecord> = Object.create(null);
  const scale: Record<string, 'percent' | 'fraction' | 'mixed'> = Object.create(null);
  const overHundred: SoaReport['overHundred'] = [];
  const unreadable: SoaReport['unreadable'] = [];
  const readAsFractions: string[] = [];
  const skipped = stray;
  let rowsRead = 0;
  for (const [scheme, a] of by) {
    const classes = [...a.classes];
    const reading = classes.filter((k) => !k.startsWith('other:'));
    let reason = '';
    if (classes.length === 0) reason = 'Product Category is blank on every row, so the class (PMS or AIF) cannot be read';
    else if (classes.length > 1) reason = 'its rows give more than one Product Category reading (' + classes.map((k) => k.replace(/^other:/, '')).join(', ') + '), so the class cannot be read';
    else if (reading.length === 0) reason = 'Product Category "' + classes[0]!.slice(6) + '" is neither PMS nor AIF';
    if (reason) { unreadable.push({ scheme, reason }); continue; }
    if (a.rows.length === 0) { unreadable.push({ scheme, reason: 'no row with a usable holding' }); continue; }
    const plainRows = a.rows.filter((x) => !x.pct);
    const plainMax = Math.max(0, ...plainRows.map((x) => x.hold));
    const plainSum = plainRows.reduce((s, x) => s + x.hold, 0);
    // the unit rule (header): steps 2 and 3 settle the plain values as percent; otherwise (step 4) they are fractions when
    // they add to about 1, and the scheme is refused when they do not
    const plainPercent = plainRows.length > 0 && (plainMax > 1 || plainSum > 1 + PERCENT_TOLERANCE + EDGE);
    // step 4 judges the WHOLE scheme: percent-formatted cells as their stored fractions plus plain values as typed (W-50b)
    const wholeSum = a.rows.reduce((s, x) => s + x.hold, 0);
    const plainFraction = plainRows.length > 0 && !plainPercent && Math.abs(wholeSum - 1) <= PERCENT_TOLERANCE + EDGE;
    if (plainRows.length > 0 && !plainPercent && !plainFraction) { unreadable.push({ scheme, reason: SOA_AMBIGUOUS_TEXT }); continue; }
    for (const k of Object.keys(skipped) as SoaSkipReason[]) skipped[k] += a.skipped[k];
    scale[scheme] = plainPercent ? (plainRows.length === a.rows.length ? 'percent' : 'mixed') : 'fraction';
    if (plainFraction) readAsFractions.push(scheme);
    const mcap = new Map<string, number>();
    const sector = new Map<string, number>();
    const stocks: Array<[string, number, string]> = [];
    let total = 0;
    let secTotal = 0;
    for (const x of a.rows) {
      const h = x.pct || plainFraction ? x.hold * 100 : x.hold;
      const m = x.cash ? 'Others' : x.mcap;
      mcap.set(m, (mcap.get(m) ?? 0) + h);
      if (!x.cash) {
        sector.set(x.sector, (sector.get(x.sector) ?? 0) + h);
        stocks.push([x.company, r4(h) as number, m]);
        secTotal += h;
      }
      total += h;
    }
    const share = (mp: Map<string, number>, d: number): Record<string, number> => {
      const o: Record<string, number> = Object.create(null);
      for (const [key, v] of mp) o[key] = r4((v / d) * 100) as number;
      return o;
    };
    const ts = secTotal || total;
    records[scheme] = {
      mcap: share(mcap, total), sector: share(sector, ts),
      stocks: stocks.sort((p, q) => q[1] - p[1]), weight: r4(total) as number,
      uploaded: true, pcls: reading[0] as SoaClass,
    };
    if (total > 100 + 100 * PERCENT_TOLERANCE) overHundred.push({ scheme, total: r4(total) as number });
    rowsRead += a.rows.length;
  }
  const names = Object.keys(records);
  if (names.length === 0 && unreadable.length === 0) return { ok: false, reason: 'the statement has no scheme rows' };
  return {
    ok: true, records,
    report: { schemesRead: names.length, rowsRead, rowsSkipped: skipped, scale, readAsFractions, overHundred, unreadable, nearNames: nearNameGroups([...by.keys()]) },
  };
}

export type LoadedSoa = { fileName: string; bytes: number; sha256: string; sheet: string; records: Record<string, SoaRecord>; report: SoaReport };

/** A PMS/AIF performance workbook (sheets named PMS or AIF) is a different input. */
const PERFORMANCE_TEXT = 'this looks like a PMS/AIF performance file (it has a sheet named PMS or AIF): load it in the PMS/AIF performance input; this input reads the client statement with holdings (Product Category, Scheme Name, Company Name, Corrected Name, Holding(%), Sector, ISIN, SEBI Mcap)';

/** Reads one client statement workbook. The first sheet with the statement's headings is read. Refused, with the reason and
 * nothing kept, when it is not a workbook, breaks a limit, is a performance file, has no statement layout, or yields no
 * scheme with a readable class. The messages carry no file name and no scheme name. */
export function loadSoaLookthrough(bytes: Uint8Array, fileName: string, xlsx: ClientSheetJS): LoadedSoa | ClientUploadError {
  const got = readClientSheets(bytes, xlsx);
  if (isClientUploadError(got)) return got;
  let firstFailure = '';
  for (const s of got.sheets) {
    const read = readSoaLookthrough(s.rows, s.percentCells);
    if (!read.ok) { firstFailure ||= read.reason; continue; }
    if (read.report.schemesRead === 0) {
      return { refused: true, reason: 'no-records', message: 'no scheme could be read: none has a readable class (PMS or AIF), a usable holding and weights of a known unit (fractions or percent)', detail: read.report.unreadable.map((u) => u.scheme + ': ' + u.reason) };
    }
    return { fileName, bytes: bytes.length, sha256: sha256Hex(bytes), sheet: s.name, records: read.records, report: read.report };
  }
  if (got.sheets.some((s) => /^(pms|aif)$/i.test(s.name.trim()))) return { refused: true, reason: 'wrong-layout', message: PERFORMANCE_TEXT };
  return { refused: true, reason: 'not-this-layout', message: `not the client statement layout: ${firstFailure || 'no sheet found'}` };
}
