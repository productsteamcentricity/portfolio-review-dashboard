// The PMS/AIF performance workbook (W-190, D221 items 1 to 3; KI-033; CR-0018): a workbook with a sheet named PMS and/or a
// sheet named AIF, one row per strategy, picked in section 1's "Fund monitor files" group. Its rows replace the embedded
// PMS_PERF and/or AIF_PERF in this browser only, as an uploaded MF Monitor replaces MF_PERF.
//
// The live page (09_parsers.js parsePMS, parsePAsheet) reads these sheets by column POSITION (Category, Name, Inception,
// AUM, 1M, 3M, 6M, 1Y, [2Y on the PMS sheet], 3Y, 5Y, SI, Large, Mid, Small, Others) and multiplies every return and
// market-cap cell by 100 (KI-033). This reader finds the same columns by their HEADINGS, in the first 20 rows:
//   - required: a name heading and the seven return headings 1M, 3M, 6M, 1Y, 3Y, 5Y and SI ("1M", "1 M", "1 Month",
//     "Scheme Return 1 Month" of the vendor file, ingest/vendor/pms-performance.ts, and the like); a sheet without them
//     refuses the WHOLE file, with the headings looked for and the ones missing;
//   - optional: 2Y, Category, Inception, AUM and the market-cap columns Large, Mid, Small and Others; one that is absent
//     gives an empty field (as the live page gives for an empty cell) and is named in the report;
//   - percent or fraction, per sheet, for the returns and for the market-cap columns apart, never by a blind x100: a cell whose
//     number format is a percent format holds a fraction (x100, as the statement reader's rule 1); plain numbers whose
//     largest absolute value is at most 1.5 are fractions (x100, the live page's rule for holdings in parsePMS), else percent
//     as typed. A fraction is read as the live page reads it, r4(num(x) x 100), so a file in the live layout gives the live
//     figures to the digit;
//   - AUM as typed (num); inception by fmtDate (a date cell as yyyy-mm-dd), the category as written;
//   - a name met twice in one sheet (whitespace collapsed): the first row is kept unless its returns are all empty (the
//     monthly tool's rule, refresh_pms_perf.js), and the name is reported. The live page kept the last;
//   - the file states no date (CR-0018), so no row carries `asOn`: the tables say the as-on date is not given.
// A sheet that is absent leaves its block embedded. Pure: SheetJS is passed in; nothing of a refused file is kept.

import type { Aoa } from './vendor/cells.ts';
import { clean, fmtDate, num, r4 } from './vendor/cells.ts';
import { pmsKey } from './vendor/pms-performance.ts';
import { cellKey, headingKey, isClientUploadError, readClientSheets, type ClientSheetJS, type PercentCells } from './client-workbook.ts';
import { monitorKindShown, type LoadedMonitor, type MonitorLoadError } from './load-monitor.ts';
import { sha256Hex } from '../services/sha256.ts';

export type PaPeriod = '1M' | '3M' | '6M' | '1Y' | '2Y' | '3Y' | '5Y' | 'SI';
export type PaRecord = {
  category: string; inception: string; aum: number | null;
  r: Partial<Record<PaPeriod, number | null>>;
  mcap: { Large: number | null; Mid: number | null; Small: number | null; Others: number | null };
};

const REQUIRED: readonly PaPeriod[] = ['1M', '3M', '6M', '1Y', '3Y', '5Y', 'SI'];
const ORDER: readonly PaPeriod[] = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', 'SI'];
const MCAP = ['Large', 'Mid', 'Small', 'Others'] as const;
type McapKey = typeof MCAP[number];

const NAME_HEADINGS = ['scheme name', 'strategy name', 'strategy', 'scheme', 'fund name', 'product name', 'name'];
const CATEGORY_HEADINGS = ['category', 'strategy category', 'scheme category', 'sub category', 'sub-category'];
const INCEPTION_HEADINGS = ['inception', 'inception date', 'date of inception'];

/** The headings looked for, named in a refusal. */
export const PA_HEADINGS_TEXT = 'a name heading (Scheme Name, Strategy or Name) and the returns 1M, 3M, 6M, 1Y, 3Y, 5Y and SI (written "1M", "1 Month", "Scheme Return 1 Month" or the like); optional: 2Y, Category, Inception, AUM, Large, Mid, Small, Others';

/** The return period a heading names, or null: "1M", "1 M", "1 Mth", "1 Month", "Scheme Return 1 Month", "1Y", "1 Yr", "1 Year",
 * "SI", "Since Inception" and the like, with or without "(%)". */
export function periodOf(heading: unknown): PaPeriod | null {
  const t = headingKey(heading).replace(/\(%\)|%/g, ' ').replace(/^(scheme\s+)?returns?\s*/, '').replace(/\s*returns?$/, '').replace(/\s+/g, ' ').trim();
  if (/^(si|since inception)$/.test(t)) return 'SI';
  const m = /^(\d{1,2})\s*(m|mth|mths|month|months|y|yr|yrs|year|years)$/.exec(t);
  if (!m) return null;
  const k = `${m[1]}${m[2]!.startsWith('m') ? 'M' : 'Y'}`;
  return (ORDER as readonly string[]).includes(k) ? k as PaPeriod : null;
}

/** The market-cap column a heading names, or null. */
function mcapOf(heading: unknown): McapKey | null {
  const t = headingKey(heading).replace(/\(%\)|%/g, ' ').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^large( cap)?$/.test(t) || t === 'largecap') return 'Large';
  if (/^mid( cap)?$/.test(t) || t === 'midcap') return 'Mid';
  if (/^small( cap)?$/.test(t) || t === 'smallcap') return 'Small';
  if (/^others?$/.test(t)) return 'Others';
  return null;
}

type Cols = { h: number; name: number; category: number; inception: number; aum: number; r: Partial<Record<PaPeriod, number>>; mcap: Partial<Record<McapKey, number>> };

function locate(rows: Aoa): { ok: true; cols: Cols } | { ok: false; reason: string } {
  let best: { cols: Cols; missing: string[] } | null = null;
  let nameRow = false, returnRow = false;
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const row = rows[i] ?? [];
    const first = (names: readonly string[]): number => {
      for (const n of names) { const j = row.findIndex((c) => headingKey(c) === n); if (j >= 0) return j; }
      return -1;
    };
    const name = first(NAME_HEADINGS);
    const r: Cols['r'] = {};
    const mcap: Cols['mcap'] = {};
    row.forEach((c, j) => {
      const p = periodOf(c); if (p && r[p] === undefined) r[p] = j;
      const m = mcapOf(c); if (m && mcap[m] === undefined) mcap[m] = j;
    });
    if (name < 0 && Object.keys(r).length === 0) continue;
    if (name >= 0) nameRow = true;
    if (REQUIRED.every((p) => r[p] !== undefined)) returnRow = true;
    const aum = row.findIndex((c) => headingKey(c).startsWith('aum'));
    const cols: Cols = { h: i, name, category: first(CATEGORY_HEADINGS), inception: first(INCEPTION_HEADINGS), aum, r, mcap };
    const missing = [...(name < 0 ? ['a name heading'] : []), ...REQUIRED.filter((p) => r[p] === undefined)];
    if (missing.length === 0) return { ok: true, cols };
    if (!best || missing.length < best.missing.length) best = { cols, missing };
  }
  const twoRows = nameRow && returnRow;
  if (best && twoRows) return { ok: false, reason: 'the name and the return headings are not on one row (the headings must be one row: a name heading and 1M to SI)' };
  return { ok: false, reason: best ? `heading missing: ${best.missing.join(', ')}` : 'no row of headings in the first 20 rows' };
}

/** How a sheet's returns (or market-cap shares) were read: by its LAYOUT (D226 F1), never by the values. */
export type PaScale = 'percent' | 'fraction';
/** The largest return of a sheet, as read (percent), with its strategy and period. */
export type PaLargest = { value: number; name: string; period: PaPeriod };

/** D226 F1: the plausibility check of the fraction layout (the reviewer's test): a plain return above this in absolute value
 * (1,000 % once read) refuses the sheet, as does a median of the plain absolute returns above PA_FRACTION_MEDIAN_MAX. */
export const PA_FRACTION_ABS_MAX = 10;
export const PA_FRACTION_MEDIAN_MAX = 1.5;
/** D226 F2: the largest AUM the page reads, in crore. */
export const PA_AUM_MAX_CR = 1_000_000;
/** D226 F6: how far a row's market-cap shares may be from 100 (percentage points). */
export const PA_MCAP_TOLERANCE = 1;

const PERIOD_WORDS: Readonly<Record<PaPeriod, string>> = { '1M': '1 month', '3M': '3 months', '6M': '6 months', '1Y': '1 year', '2Y': '2 years', '3Y': '3 years', '5Y': '5 years', SI: 'since inception' };
export const periodWords = (p: PaPeriod): string => PERIOD_WORDS[p];

export type PaSheetReport = {
  sheet: string; rows: number;
  /** 'fraction': the short headings of the live layout (x100); 'percent': the vendor's "Scheme Return ..." headings (as typed). */
  returns: PaScale; mcap: PaScale;
  /** Cells formatted as a percent (always a fraction, x100). */
  formatted: number;
  largest: PaLargest | null;
  /** Percent layout only: every return is at most 1.5, so the file may hold fractions read 100 times too small. */
  allSmall: boolean;
  absent: string[]; duplicates: string[];
  /** Rows whose market-cap shares do not add to about 100: their split is left empty. */
  mcapLeftOut: Array<{ name: string; total: number }>;
  /** D226 F5: strategies with no category in the file that keep the embedded one; and AIF strategies with none at all. */
  categoryKept: string[]; categoryNone: string[];
  /** D226 F2: the AUM was in rupees (the vendor layout) and is shown in crore. */
  aumRupees: boolean;
};
export type PaSheetRead = { ok: true; records: Record<string, PaRecord>; report: PaSheetReport } | { ok: false; reason: string };

/** A cell as a number: a text that ends in "%" is percent as written; `pct` says the number is already percent. */
function cellOf(v: unknown): { x: number; pct: boolean } | null {
  if (typeof v === 'string' && /%\s*$/.test(v)) { const x = num(v.replace(/%\s*$/, '')); return x === null ? null : { x, pct: true }; }
  const x = num(v);
  return x === null ? null : { x, pct: false };
}

/** D226 F9: an inception cell that is a plain Excel day number (20000 to 80000) is that day; else fmtDate's reading. */
function inceptionOf(v: unknown): string {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 20000 && v <= 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  return fmtDate(v);
}

/** Reads one PMS or AIF sheet's rows. `embedded`: the embedded table of the same block, for a category the file leaves out. */
export function readPaSheet(sheet: string, rows: Aoa, percentCells: PercentCells = new Set(), embedded: Readonly<Record<string, unknown>> | null = null): PaSheetRead {
  const loc = locate(rows);
  if (!loc.ok) return loc;
  const c = loc.cols;
  const start = c.h + 1;
  const head = rows[c.h] ?? [];
  // D226 F1: the layout decides the unit, as the monthly tools do (build_pms_aif.js: short headings, x100; refresh_pms_perf.js:
  // the vendor's "Scheme Return ..." headings, as typed); a percent-formatted cell holds a fraction in either
  const vendor = Object.values(c.r).some((j) => /^scheme returns?\b/.test(headingKey(head[j!])));
  const unit: PaScale = vendor ? 'percent' : 'fraction';
  let formatted = 0;
  const read = (i: number, j: number | undefined): number | null => {
    if (j === undefined || j < 0) return null;
    const v = cellOf((rows[i] ?? [])[j]);
    if (v === null) return null;
    if (percentCells.has(cellKey(i, j))) { formatted++; return r4(v.x * 100); }
    if (v.pct) return v.x;
    return unit === 'fraction' ? r4(v.x * 100) : v.x;
  };
  // the plausibility check of the fraction layout, on the plain number cells as typed
  if (!vendor) {
    const plain: number[] = [];
    for (let i = start; i < rows.length; i++) {
      for (const p of ORDER) {
        const j = c.r[p];
        if (j === undefined || percentCells.has(cellKey(i, j))) continue;
        const v = cellOf((rows[i] ?? [])[j]);
        if (v === null || v.pct) continue;
        if (Math.abs(v.x) > PA_FRACTION_ABS_MAX) {
          return { ok: false, reason: `the returns are read as fractions (the short headings 1M to SI), but the ${periodWords(p)} return of ${clean((rows[i] ?? [])[c.name]) || `row ${i + 1}`} is ${v.x}, which would be ${r4(v.x * 100)}%: the sheet is not used. Type the returns as fractions (0.153 for 15.3%), or format the cells as percent` };
        }
        plain.push(Math.abs(v.x));
      }
    }
    plain.sort((x, y) => x - y);
    const med = plain.length === 0 ? 0 : plain.length % 2 ? plain[(plain.length - 1) / 2]! : (plain[plain.length / 2 - 1]! + plain[plain.length / 2]!) / 2;
    if (med > PA_FRACTION_MEDIAN_MAX) {
      return { ok: false, reason: `the returns are read as fractions (the short headings 1M to SI), but half of them are above ${PA_FRACTION_MEDIAN_MAX} (more than ${PA_FRACTION_MEDIAN_MAX * 100}%), so they look typed as percent: the sheet is not used. Type the returns as fractions (0.153 for 15.3%), or format the cells as percent` };
    }
  }
  const embeddedByKey = new Map<string, string>();
  for (const [k, v] of Object.entries(embedded ?? {})) {
    const cv = (v as { category?: unknown } | null)?.category;
    const cat = typeof cv === 'string' ? cv.trim() : '';
    if (cat) embeddedByKey.set(pmsKey(k), cat);
  }
  const records: Record<string, PaRecord> = Object.create(null);
  const keyOf = new Map<string, string>();
  const duplicates: string[] = [];
  const mcapLeftOut: PaSheetReport['mcapLeftOut'] = [];
  const categoryKept: string[] = [];
  const categoryNone: string[] = [];
  let largest: PaLargest | null = null;
  let allSmall = true, any = false;
  let n = 0;
  for (let i = start; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const name = clean(row[c.name]).replace(/\s+/g, ' ');
    if (!name) continue;
    const r: PaRecord['r'] = {};
    for (const p of ORDER) if (c.r[p] !== undefined) r[p] = read(i, c.r[p]);
    let aum = c.aum >= 0 ? num(row[c.aum]) : null;
    if (aum !== null && vendor) aum = Math.round(aum / 1e7); // D226 F2: rupees to crore, as refresh_pms_perf.js
    if (aum !== null && aum > PA_AUM_MAX_CR) return { ok: false, reason: `the AUM of ${name} is ${aum} crore, above the ${PA_AUM_MAX_CR.toLocaleString('en-IN')} crore the page reads: the sheet is not used` };
    let mcap: PaRecord['mcap'] = { Large: read(i, c.mcap.Large), Mid: read(i, c.mcap.Mid), Small: read(i, c.mcap.Small), Others: read(i, c.mcap.Others) };
    // D226 F6: a row whose shares do not add to about 100 keeps no split
    const present = MCAP.filter((m) => c.mcap[m] !== undefined);
    const vals = present.map((m) => mcap[m]).filter((x): x is number => x !== null);
    if (vals.length > 0) {
      const total = r4(vals.reduce((t, x) => t + x, 0)) as number;
      const whole = c.mcap.Others !== undefined && vals.length === present.length;
      if (total > 100 + PA_MCAP_TOLERANCE || (whole && total < 100 - PA_MCAP_TOLERANCE) || (total > 0 && total <= 1.5)) { // at most 1.5 together: typed as fractions, never read as 0.6 %
        mcapLeftOut.push({ name, total });
        mcap = { Large: null, Mid: null, Small: null, Others: null };
      }
    }
    let category = c.category >= 0 ? clean(row[c.category]) : '';
    const key = pmsKey(name);
    if (!category) {
      const kept = embeddedByKey.get(key);
      if (kept) { category = kept; categoryKept.push(name); }
      else if (sheet.trim().toLowerCase() === 'aif') categoryNone.push(name);
    }
    const rec: PaRecord = { category, inception: c.inception >= 0 ? inceptionOf(row[c.inception]) : '', aum, r, mcap };
    // D226 F7: one strategy filed twice is told by the monthly tool's key (pmsKey), not the exact text
    const prevName = keyOf.get(key);
    if (prevName !== undefined) {
      duplicates.push(name);
      if (Object.values(records[prevName]!.r).every((v) => v == null)) records[prevName] = rec;
      continue;
    }
    keyOf.set(key, name);
    records[name] = rec;
    n++;
  }
  for (const [name, rec] of Object.entries(records)) {
    for (const p of ORDER) {
      const v = rec.r[p];
      if (v == null) continue;
      any = true;
      if (Math.abs(v) > 1.5) allSmall = false;
      if (largest === null || Math.abs(v) > Math.abs(largest.value)) largest = { value: v, name, period: p };
    }
  }
  const absent = [
    ...(c.r['2Y'] === undefined ? ['2Y'] : []), ...(c.category < 0 ? ['Category'] : []), ...(c.inception < 0 ? ['Inception'] : []),
    ...(c.aum < 0 ? ['AUM'] : []), ...MCAP.filter((m) => c.mcap[m] === undefined),
  ];
  return {
    ok: true, records,
    report: { sheet, rows: n, returns: unit, mcap: unit, formatted, largest, allSmall: vendor && any && allSmall, absent, duplicates, mcapLeftOut, categoryKept, categoryNone, aumRupees: vendor && c.aum >= 0 },
  };
}

export type PaBlocks = { PMS_PERF?: Record<string, PaRecord>; AIF_PERF?: Record<string, PaRecord> };
export type PaRead = { ok: true; blocks: PaBlocks; reports: PaSheetReport[] } | { ok: false; reason: string };

/** The sheet named PMS and the sheet named AIF (letter case and spaces around ignored, as the live page's lower-case test). */
export function paSheetsOf(names: readonly string[]): { pms?: string; aif?: string } {
  const find = (w: string): string | undefined => names.find((n) => n.trim().toLowerCase() === w);
  const pms = find('pms'), aif = find('aif');
  return { ...(pms !== undefined ? { pms } : {}), ...(aif !== undefined ? { aif } : {}) };
}

/** Reads the PMS and AIF sheets; a sheet whose headings do not fit refuses the whole file. */
/** The embedded PMS and AIF tables, for a category the file leaves out (D226 F5). */
export type PaEmbedded = { PMS_PERF?: Readonly<Record<string, unknown>> | null; AIF_PERF?: Readonly<Record<string, unknown>> | null };

export function readPaPerformance(sheets: ReadonlyArray<{ name: string; rows: Aoa; percentCells?: PercentCells }>, embedded: PaEmbedded | null = null): PaRead {
  const { pms, aif } = paSheetsOf(sheets.map((s) => s.name));
  if (pms === undefined && aif === undefined) return { ok: false, reason: 'no sheet named PMS or AIF' };
  const blocks: PaBlocks = {};
  const reports: PaSheetReport[] = [];
  for (const [block, name] of [['PMS_PERF', pms], ['AIF_PERF', aif]] as const) {
    if (name === undefined) continue;
    const s = sheets.find((x) => x.name === name)!;
    const r = readPaSheet(name, s.rows, s.percentCells, embedded?.[block] ?? null);
    if (!r.ok) return { ok: false, reason: `the sheet "${name}": ${r.reason}; looked for ${PA_HEADINGS_TEXT}` };
    if (Object.keys(r.records).length === 0) return { ok: false, reason: `the sheet "${name}" has no strategy row` };
    blocks[block] = r.records;
    reports.push(r.report);
  }
  return { ok: true, blocks, reports };
}

/** Reads one PMS/AIF performance workbook for the "PMS/AIF performance" slot. The file states no date (CR-0018). */
export function loadPaPerformance(bytes: Uint8Array, fileName: string, xlsx: ClientSheetJS, embedded: PaEmbedded | null = null): LoadedMonitor | MonitorLoadError {
  const got = readClientSheets(bytes, xlsx);
  if (isClientUploadError(got)) {
    const reason = got.reason === 'too-large' || got.reason === 'unreadable' || got.reason === 'too-many-sheets' || got.reason === 'too-many-cells' ? got.reason : 'unreadable';
    return { refused: true, reason, message: got.message };
  }
  const read = readPaPerformance(got.sheets, embedded);
  if (!read.ok) {
    const monitor = monitorKindShown(got.sheets.map((x) => x.name), (n) => got.sheets.find((x) => x.name === n)?.rows);
    const shown = monitor !== null ? MONITOR_SHOWN[monitor] : got.sheets.length > 0 ? otherKindShown(got.sheets[0]!.rows) : null;
    if (read.reason === 'no sheet named PMS or AIF' && shown) return { refused: true, reason: 'wrong-slot', message: shown };
    return { refused: true, reason: 'not-a-monitor', message: `not a PMS/AIF performance file: ${read.reason}` + (read.reason === 'no sheet named PMS or AIF' ? `; looked for a sheet named PMS and/or a sheet named AIF with ${PA_HEADINGS_TEXT}` : '') };
  }
  const pms = Object.keys(read.blocks.PMS_PERF ?? {}).length;
  const aif = Object.keys(read.blocks.AIF_PERF ?? {}).length;
  return { kind: 'pms-aif', fileName, bytes: bytes.length, sha256: sha256Hex(bytes), date: '', schemes: pms + aif, benchmarks: 0, blocks: read.blocks, pa: { pms, aif, reports: read.reports } };
}

const MONITOR_SHOWN: Readonly<Record<string, string>> = {
  'mf-regular': 'this looks like an MF Monitor (Regular), not a PMS/AIF performance file: pick it in the slot for an MF Monitor (Regular)',
  'mf-direct': 'this looks like an MF Monitor (Direct), not a PMS/AIF performance file: pick it in the slot for an MF Monitor (Direct)',
  mf: 'this looks like an MF Monitor, not a PMS/AIF performance file: pick it in an MF Monitor slot',
  sif: 'this looks like a SIF Monitor, not a PMS/AIF performance file: pick it in the slot for a SIF Monitor',
};

/** A file of another input picked in this slot, by what its first sheet shows: the client statement, the vendor holdings sheet
 * or the vendor Debt Analytics sheet. Null when it shows none of them. */
function otherKindShown(rows: Aoa): string | null {
  for (let i = 0; i < Math.min(20, rows.length); i++) {
    const keys = (rows[i] ?? []).map(headingKey);
    if (keys.includes('product category') && keys.includes('scheme name')) return 'this looks like a client statement with holdings (Product Category, Scheme Name...), not a PMS/AIF performance file: pick it in the PMS/AIF statement slot of the client look-through uploads';
    if (keys.includes('scheme name') && keys.includes('holding(%)')) return 'this looks like a vendor analytics sheet with holdings (Scheme Name, Holding(%)...), not a PMS/AIF performance file: pick a holdings sheet in the PMS/AIF statement slot, a Debt Analytics sheet in the bonds slot';
    if (keys[0]?.startsWith('instrument') && (keys[1] ?? '').includes('allocation')) return 'this looks like a bonds sheet (Instrument Name, % Allocation...), not a PMS/AIF performance file: pick it in the bonds slot of the client look-through uploads';
  }
  return null;
}
