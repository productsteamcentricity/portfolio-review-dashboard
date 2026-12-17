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
    const aum = row.findIndex((c) => headingKey(c).startsWith('aum'));
    const cols: Cols = { h: i, name, category: first(CATEGORY_HEADINGS), inception: first(INCEPTION_HEADINGS), aum, r, mcap };
    const missing = [...(name < 0 ? ['a name heading'] : []), ...REQUIRED.filter((p) => r[p] === undefined)];
    if (missing.length === 0) return { ok: true, cols };
    if (!best || missing.length < best.missing.length) best = { cols, missing };
  }
  return { ok: false, reason: best ? `heading missing: ${best.missing.join(', ')}` : 'no row of headings in the first 20 rows' };
}

/** How a sheet's returns (or market-cap shares) were read. */
export type PaScale = 'percent' | 'fraction' | 'mixed' | 'none';

/** The unit rule (header): percent-formatted cells x100; plain values x100 when their largest absolute value is at most 1.5. */
function unitOf(rows: Aoa, start: number, cols: readonly number[], pct: PercentCells): { scaleOf: (i: number, j: number) => boolean; scale: PaScale } {
  let plainMax = 0, plain = 0, formatted = 0;
  for (let i = start; i < rows.length; i++) {
    const row = rows[i] ?? [];
    for (const j of cols) {
      const x = num(row[j]);
      if (x === null) continue;
      if (pct.has(cellKey(i, j))) { formatted++; continue; }
      plain++;
      plainMax = Math.max(plainMax, Math.abs(x));
    }
  }
  const plainFraction = plain > 0 && plainMax <= 1.5;
  const scale: PaScale = plain + formatted === 0 ? 'none' : formatted === 0 ? (plainFraction ? 'fraction' : 'percent') : plain === 0 || plainFraction ? 'fraction' : 'mixed';
  return { scaleOf: (i, j) => pct.has(cellKey(i, j)) || plainFraction, scale };
}

export type PaSheetReport = { sheet: string; rows: number; returns: PaScale; mcap: PaScale; absent: string[]; duplicates: string[] };
export type PaSheetRead = { ok: true; records: Record<string, PaRecord>; report: PaSheetReport } | { ok: false; reason: string };

/** Reads one PMS or AIF sheet's rows. */
export function readPaSheet(sheet: string, rows: Aoa, percentCells: PercentCells = new Set()): PaSheetRead {
  const loc = locate(rows);
  if (!loc.ok) return loc;
  const c = loc.cols;
  const start = c.h + 1;
  const retCols = ORDER.flatMap((p) => (c.r[p] === undefined ? [] : [c.r[p]!]));
  const mcCols = MCAP.flatMap((m) => (c.mcap[m] === undefined ? [] : [c.mcap[m]!]));
  const ret = unitOf(rows, start, retCols, percentCells);
  const mc = unitOf(rows, start, mcCols, percentCells);
  const read = (i: number, j: number | undefined, u: typeof ret): number | null => {
    if (j === undefined || j < 0) return null;
    const x = num((rows[i] ?? [])[j]);
    return x === null ? null : u.scaleOf(i, j) ? r4(x * 100) : x;
  };
  const records: Record<string, PaRecord> = Object.create(null);
  const duplicates: string[] = [];
  let n = 0;
  for (let i = start; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const name = clean(row[c.name]).replace(/\s+/g, ' ');
    if (!name) continue;
    const r: PaRecord['r'] = {};
    for (const p of ORDER) if (c.r[p] !== undefined) r[p] = read(i, c.r[p], ret);
    const rec: PaRecord = {
      category: c.category >= 0 ? clean(row[c.category]) : '',
      inception: c.inception >= 0 ? fmtDate(row[c.inception]) : '',
      aum: c.aum >= 0 ? num(row[c.aum]) : null,
      r,
      mcap: { Large: read(i, c.mcap.Large, mc), Mid: read(i, c.mcap.Mid, mc), Small: read(i, c.mcap.Small, mc), Others: read(i, c.mcap.Others, mc) },
    };
    const prev = records[name];
    if (prev) {
      duplicates.push(name);
      if (Object.values(prev.r).every((v) => v == null)) records[name] = rec;
      continue;
    }
    records[name] = rec;
    n++;
  }
  const absent = [
    ...(c.r['2Y'] === undefined ? ['2Y'] : []), ...(c.category < 0 ? ['Category'] : []), ...(c.inception < 0 ? ['Inception'] : []),
    ...(c.aum < 0 ? ['AUM'] : []), ...MCAP.filter((m) => c.mcap[m] === undefined),
  ];
  return { ok: true, records, report: { sheet, rows: n, returns: ret.scale, mcap: mc.scale, absent, duplicates } };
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
export function readPaPerformance(sheets: ReadonlyArray<{ name: string; rows: Aoa; percentCells?: PercentCells }>): PaRead {
  const { pms, aif } = paSheetsOf(sheets.map((s) => s.name));
  if (pms === undefined && aif === undefined) return { ok: false, reason: 'no sheet named PMS or AIF' };
  const blocks: PaBlocks = {};
  const reports: PaSheetReport[] = [];
  for (const [block, name] of [['PMS_PERF', pms], ['AIF_PERF', aif]] as const) {
    if (name === undefined) continue;
    const s = sheets.find((x) => x.name === name)!;
    const r = readPaSheet(name, s.rows, s.percentCells);
    if (!r.ok) return { ok: false, reason: `the sheet "${name}": ${r.reason}; looked for ${PA_HEADINGS_TEXT}` };
    if (Object.keys(r.records).length === 0) return { ok: false, reason: `the sheet "${name}" has no strategy row` };
    blocks[block] = r.records;
    reports.push(r.report);
  }
  return { ok: true, blocks, reports };
}

/** Reads one PMS/AIF performance workbook for the "PMS/AIF performance" slot. The file states no date (CR-0018). */
export function loadPaPerformance(bytes: Uint8Array, fileName: string, xlsx: ClientSheetJS): LoadedMonitor | MonitorLoadError {
  const got = readClientSheets(bytes, xlsx);
  if (isClientUploadError(got)) {
    const reason = got.reason === 'too-large' || got.reason === 'unreadable' || got.reason === 'too-many-sheets' || got.reason === 'too-many-cells' ? got.reason : 'unreadable';
    return { refused: true, reason, message: got.message };
  }
  const read = readPaPerformance(got.sheets);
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
