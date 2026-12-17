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
//   - W-73: a scheme is REFUSED (listed in unreadable, the other schemes read as before) when a Holding(%) cell of it is not a
//     finite number ("not a finite number"), or when its total read as percent (after the unit rule above), rounded to two
//     decimals, is above SOA_TOTAL_CAP_PCT, a default awaiting the owner ("adds to more than 1,000%"; a sum of finite cells
//     that overflows counts as above, W-73b); the reasons print no
//     figure of the rows. Negative rows are counted per returned scheme (negativeRows), and "no usable row" says how many
//     were negative. A scheme read as percent as typed whose total is not about 100, but whose plain non-cash values under 1
//     read as fractions would make it about 100, is read as typed and listed (smallBesideLarge; W-73b);
//   - names are never joined: the scheme name is the cell's trimmed text, and names that differ only in case, spacing or
//     punctuation are listed in the report as near-names (Q-80 a: joined only through the product-bank pins).

import { isCash, locateAnalytics, readEquityAnalytics } from './vendor/analytics.ts';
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
  /** W-73: per returned scheme, the rows left out because their Holding(%) is negative (only schemes with one or more). They
   * are also counted in rowsSkipped['holding-zero-or-negative']. */
  negativeRows: Record<string, number>;
  /** W-73b: returned schemes read as percent as typed whose total is NOT within PERCENT_TOLERANCE of 100, but would be if
   * their plain, non-cash values under 1 were read as fractions (times 100); with the total as typed (r4). Read as typed,
   * never refused or changed for it. */
  smallBesideLarge: Array<{ scheme: string; total: number }>;
  /** Spellings of what may be one scheme; not joined. */
  nearNames: string[][];
  /** W-190 (D221 item 4): set when the sheet is the vendor's holdings layout (Equity Analytics shape), not the statement:
   * `fractions` when the largest Holding(%) of the file is at most 1.5, so every Holding(%) was read as a fraction (x100). */
  vendor?: { fractions: boolean };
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

/** W-73: the most one scheme's Holding(%) column may add to, read as percent (after the unit rule): a scheme adding to MORE
 * than this is refused. MODERATOR DEFAULT AWAITING THE OWNER (ten times a whole portfolio: a geared long-short statement can
 * honestly add to more than 100, so the cap is far above it; the other option is 200). */
export const SOA_TOTAL_CAP_PCT = 1000;
const CAP_TEXT = SOA_TOTAL_CAP_PCT.toLocaleString('en-IN');
/** W-73: the refusals for a total the page cannot use. They print no figure of the rows (never an exponent, NaN or Infinity). */
export const SOA_NOT_FINITE_CELL_TEXT = 'a value in its Holding(%) column is not a finite number, so no weight is read from this scheme';
export const SOA_OVER_CAP_TEXT = `its Holding(%) column adds to more than ${CAP_TEXT}% (the most the page reads for one scheme), so no weight is read from this scheme`;
/** W-73b: the "values under 1 typed as fractions?" rule (smallBesideLarge). ONE DEFAULT AWAITING THE OWNER, all its parts: a
 * value counts when it is plain (not percent-formatted), not cash (isCash) and under 1; the scheme's plain values were read
 * as percent as typed; its typed total is not within PERCENT_TOLERANCE (half a point) of 100; and with those values times 100
 * (the others as typed) it would be within that tolerance of 100. The rule of W-73 (at most 10 rows) fired on ordinary short
 * statements (a 0.8% residual beside nine larger lines) and is replaced. */
const near100 = (t: number): boolean => Math.abs(t - 100) <= 100 * (PERCENT_TOLERANCE + EDGE);
/** A name shown in a sentence: at most max code points (a surrogate pair is never split), else cut with its length said. */
export function cutName(s: string, max = 120): string {
  const cps = Array.from(s);
  return cps.length <= max ? s : `${cps.slice(0, max).join('')}... (${cps.length} characters)`;
}
const NO_USABLE_ROW = 'no row with a usable holding';

/** num() rounds to 6 decimals by multiplying by 1e6, which turns a finite cell above about 1.8e302 into Infinity; such a
 * cell is read as its own finite value (rounding means nothing at that size), so a finite cell is never called not finite. */
function holdingOf(raw: unknown): number | null {
  const h = num(raw);
  if (h === null || Number.isFinite(h) || Number.isNaN(h)) return h;
  const f = typeof raw === 'number' ? raw : parseFloat(String(raw).trim().replace(/,/g, ''));
  return Number.isFinite(f) ? f : h;
}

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
  /** Rows skipped because the Holding(%) is below 0 (a subset of skipped['holding-zero-or-negative']). */
  negative: number;
  /** A Holding(%) cell read as NaN or an infinity (W-73). */
  notFinite: boolean;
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
    if (!a) by.set(scheme, (a = { rows: [], classes: new Set(), skipped: zero(), negative: 0, notFinite: false }));
    const cat = clean(r[c.category]);
    if (cat) a.classes.add(soaClassOf(cat) ?? 'other:' + cat);
    const company = clean(r[c.corrected]) || clean(r[c.company]);
    if (!company) { a.skipped['no-stock-name']++; continue; }
    const raw = r[c.holding];
    const hold = holdingOf(raw);
    if (hold == null) { a.skipped['holding-missing-or-not-a-number']++; continue; }
    if (!Number.isFinite(hold)) { a.notFinite = true; continue; } // W-73: the scheme is refused below
    if (hold <= 0) { a.skipped['holding-zero-or-negative']++; if (hold < 0) a.negative++; continue; }
    a.rows.push({ company, hold, pct: percentCells.has(cellKey(i, c.holding)), sector: clean(r[c.sector]) || 'Others', mcap: clean(r[c.mcap]) || 'Others', cash: isCash(company) });
  }

  const records: Record<string, SoaRecord> = Object.create(null);
  const scale: Record<string, 'percent' | 'fraction' | 'mixed'> = Object.create(null);
  const overHundred: SoaReport['overHundred'] = [];
  const unreadable: SoaReport['unreadable'] = [];
  const readAsFractions: string[] = [];
  const negativeRows: Record<string, number> = Object.create(null);
  const smallBesideLarge: SoaReport['smallBesideLarge'] = [];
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
    if (a.notFinite) { unreadable.push({ scheme, reason: SOA_NOT_FINITE_CELL_TEXT }); continue; }
    if (a.rows.length === 0) {
      const neg = a.negative === 0 ? '' : a.negative === 1 ? ': 1 row has a negative Holding(%)' : `: ${a.negative} rows have a negative Holding(%)`;
      unreadable.push({ scheme, reason: NO_USABLE_ROW + neg });
      continue;
    }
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
    // W-73: the total read as percent, after the unit rule; a sum that overflows, or one above the cap, refuses the scheme.
    // W-73b: an overflow of finite cells is a sum above the cap (the simpler true sentence); the cap is judged at the two
    // decimals a total is printed at, so 254 + 111.6 + 196.8 + 437.6 (1000.0000000000001 in floating point) is 1,000
    const pctOf = (x: Acc['rows'][number]): number => (x.pct || plainFraction ? x.hold * 100 : x.hold);
    const pctTotal = a.rows.reduce((s, x) => s + pctOf(x), 0);
    if (!Number.isFinite(pctTotal) || Math.round(pctTotal * 100) / 100 > SOA_TOTAL_CAP_PCT) { unreadable.push({ scheme, reason: SOA_OVER_CAP_TEXT }); continue; }
    for (const k of Object.keys(skipped) as SoaSkipReason[]) skipped[k] += a.skipped[k];
    if (a.negative > 0) negativeRows[scheme] = a.negative;
    scale[scheme] = plainPercent ? (plainRows.length === a.rows.length ? 'percent' : 'mixed') : 'fraction';
    if (plainFraction) readAsFractions.push(scheme);
    // W-73b: the rule above near100 (one default awaiting the owner); never for a scheme read as fractions or a formatted cell
    const small = (x: Acc['rows'][number]): boolean => !x.pct && !x.cash && x.hold < 1;
    if (plainPercent && !near100(pctTotal) && a.rows.some(small) && near100(a.rows.reduce((t, x) => t + (small(x) ? x.hold * 100 : pctOf(x)), 0))) {
      smallBesideLarge.push({ scheme, total: r4(pctTotal) as number });
    }
    const mcap = new Map<string, number>();
    const sector = new Map<string, number>();
    const stocks: Array<[string, number, string]> = [];
    let total = 0;
    let secTotal = 0;
    for (const x of a.rows) {
      const h = pctOf(x);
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
    report: { schemesRead: names.length, rowsRead, rowsSkipped: skipped, scale, readAsFractions, overHundred, unreadable, negativeRows, smallBesideLarge, nearNames: nearNameGroups([...by.keys()]) },
  };
}

/** W-190 (D221 item 4): the class of a scheme of the vendor's holdings sheet, which has no Product Category: PMS or AIF, or
 * null when it cannot be told (the caller's rule: ui/wiring.ts, by the scheme's normalised name in the PMS and AIF tables). */
export type SoaClassOf = (scheme: string) => SoaClass | null;
export const VENDOR_NO_CLASS_TEXT = 'its class (PMS or AIF) cannot be told: the holdings sheet has no Product Category, and the name, once normalised, is not one strategy of the PMS table or of the AIF table, so it is not used';
/** The live page's fraction rule for the holdings sheet (09_parsers.js parsePMS): the largest holding at most this. */
export const VENDOR_FRACTION_MAX = 1.5;

/**
 * W-190 (D221 item 4): the vendor's stock-level holdings sheet (the Equity Analytics shape: Scheme Name, Company Name, In/Out,
 * Holding(%), Sector, Asset, ..., SEBI MCAP Type), read by heading with the equity side of the analytics reader
 * (ingest/vendor/analytics.ts: the Equity rows, cash in market cap Others, shares of the scheme's total), as the live page's
 * parsePMS "holdings" mode reads it by position. As the live page: when the largest Holding(%) of the file is at most 1.5, every
 * Holding(%) is a fraction and is read times 100. Each scheme takes its class from `classOf`; one without is not used, listed.
 */
export function readVendorHoldings(rows: Aoa, classOf: SoaClassOf): SoaRead {
  const a = locateAnalytics(rows);
  if (!a.ok) return { ok: false, reason: a.reason };
  const c = a.cols.holding;
  let max = 0;
  for (let i = a.start; i < rows.length; i++) { const v = num((rows[i] ?? [])[c]); if (v != null && v > max) max = v; }
  const fractions = max <= VENDOR_FRACTION_MAX;
  const scaled: unknown[][] = rows.map((r, i) => {
    const x = [...(r ?? [])];
    if (fractions && i >= a.start && x[c] != null) { const n = num(x[c]); if (n != null) x[c] = n * 100; }
    return x;
  });
  const eq = readEquityAnalytics(scaled);
  if (!eq.ok) return { ok: false, reason: eq.reason };
  const records: Record<string, SoaRecord> = Object.create(null);
  const unreadable: SoaReport['unreadable'] = [];
  const scale: SoaReport['scale'] = Object.create(null);
  const overHundred: SoaReport['overHundred'] = [];
  for (const [scheme, rec] of Object.entries(eq.schemes)) {
    const pcls = classOf(scheme);
    if (pcls === null) { unreadable.push({ scheme, reason: VENDOR_NO_CLASS_TEXT }); continue; }
    records[scheme] = { ...rec, uploaded: true, pcls };
    scale[scheme] = fractions ? 'fraction' : 'percent';
    if (rec.weight > 100 + 100 * PERCENT_TOLERANCE) overHundred.push({ scheme, total: rec.weight });
  }
  const names = Object.keys(eq.schemes);
  if (names.length === 0) return { ok: false, reason: 'the holdings sheet has no Equity row with a holding' };
  const rowsRead = Object.values(records).reduce((n, r) => n + r.stocks.length, 0);
  return {
    ok: true, records,
    report: {
      schemesRead: Object.keys(records).length, rowsRead, rowsSkipped: zero(), scale, readAsFractions: [], overHundred, unreadable,
      negativeRows: Object.create(null), smallBesideLarge: [], nearNames: nearNameGroups(names), vendor: { fractions },
    },
  };
}

export type LoadedSoa = { fileName: string; bytes: number; sha256: string; sheet: string; records: Record<string, SoaRecord>; report: SoaReport };

/** A PMS/AIF performance workbook (sheets named PMS or AIF) is a different input. */
const PERFORMANCE_TEXT = 'this looks like a PMS/AIF performance file (it has a sheet named PMS or AIF): pick it in the PMS/AIF performance slot of the fund monitor files; this input reads the client statement with holdings (Product Category, Scheme Name, Company Name, Corrected Name, Holding(%), Sector, ISIN, SEBI Mcap) or the vendor holdings sheet (Scheme Name, Holding(%)...)';

/** Reads one client statement workbook. The first sheet with the statement's headings is read. Refused, with the reason and
 * nothing kept, when it is not a workbook, breaks a limit, is a performance file, has no statement layout, or yields no
 * scheme with a readable class. The messages carry no file name and no scheme name. */
export function loadSoaLookthrough(bytes: Uint8Array, fileName: string, xlsx: ClientSheetJS, classOf: SoaClassOf | null = null): LoadedSoa | ClientUploadError {
  const got = readClientSheets(bytes, xlsx);
  if (isClientUploadError(got)) return got;
  let firstFailure = '';
  for (const s of got.sheets) {
    let read = readSoaLookthrough(s.rows, s.percentCells);
    // W-190 (D221 item 4): a sheet that is not the statement but the vendor's holdings layout
    if (!read.ok && classOf !== null && locateAnalytics(s.rows).ok) read = readVendorHoldings(s.rows, classOf);
    if (!read.ok) { firstFailure ||= read.reason; continue; }
    if (read.report.schemesRead === 0) {
      return { refused: true, reason: 'no-records', message: 'no scheme could be read: none has a readable class (PMS or AIF), a usable holding, weights of a known unit (fractions or percent) and a Holding(%) total the page can use', detail: read.report.unreadable.map((u) => cutName(u.scheme) + ': ' + u.reason) };
    }
    return { fileName, bytes: bytes.length, sha256: sha256Hex(bytes), sheet: s.name, records: read.records, report: read.report };
  }
  if (got.sheets.some((s) => /^(pms|aif)$/i.test(s.name.trim()))) return { refused: true, reason: 'wrong-layout', message: PERFORMANCE_TEXT };
  return { refused: true, reason: 'not-this-layout', message: `not the client statement layout: ${firstFailure || 'no sheet found'}` };
}
