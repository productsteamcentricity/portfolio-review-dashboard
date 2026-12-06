// Shared by the two client upload readers (soa-lookthrough.ts, bonds.ts; plan M2.3 piece A13): the workbook read under
// the same size, sheet and cell limits as the monitor uploads (load-monitor.ts), the refusal type, and the check for
// names that differ only in spelling. Pure: SheetJS is passed in. Nothing is kept from a refused file. Not wired to a
// screen.

import { MONITOR_LIMITS, refArea, type MonitorSheetJS } from './load-monitor.ts';
import type { Aoa } from './vendor/cells.ts';
import { overSheetLimit, sheetCountBeforeParse, sheetLimitMessage } from './sheet-count.ts';

export type ClientSheetJS = MonitorSheetJS;

/** The limits are the monitor uploads' (one set of limits for every upload read from a workbook). */
export const CLIENT_LIMITS = MONITOR_LIMITS;

export type ClientUploadError = {
  refused: true;
  reason: 'too-large' | 'unreadable' | 'too-many-sheets' | 'too-many-cells' | 'wrong-layout' | 'not-this-layout' | 'no-records' | 'unusable-ratings';
  message: string;
  /** Further lines (for example each scheme not read, with its reason); never a file name. */
  detail?: string[];
};

export function isClientUploadError(x: unknown): x is ClientUploadError {
  return typeof x === 'object' && x !== null && (x as ClientUploadError).refused === true;
}

/** Cells whose number format is a percent format, as "row,column" keys (zero-based, the row and column of the same rows array
 * the reader is given). A percent-formatted cell stores a fraction (25 % is stored as 0.25). */
export type PercentCells = ReadonlySet<string>;
export const cellKey = (row: number, col: number): string => row + ',' + col;

/** True for a number format that shows a percentage ("0%", "0.00%"): a "%" outside quotes and outside a bracket. */
export function isPercentFormat(z: unknown): boolean {
  if (typeof z !== 'string') return false;
  return z.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').includes('%');
}

/** The percent-formatted number cells of a sheet, keyed against the rows array sheet_to_json({header:1}) gives (which starts
 * at the declared range's first row and column). */
function percentCellsOf(ws: Record<string, unknown>): Set<string> {
  const out = new Set<string>();
  const m = /^[$]?([A-Za-z]{1,3})[$]?([0-9]{1,7})/.exec(typeof ws['!ref'] === 'string' ? ws['!ref'] : 'A1');
  const colNo = (t: string): number => [...t.toUpperCase()].reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
  const r0 = m ? Number(m[2]) - 1 : 0, c0 = m ? colNo(m[1]!) : 0;
  for (const k of Object.keys(ws)) {
    if (k.charCodeAt(0) === 33) continue; // "!ref", "!merges"...
    const cell = ws[k] as { t?: unknown; z?: unknown } | null;
    if (!cell || typeof cell !== 'object' || cell.t !== 'n' || !isPercentFormat(cell.z)) continue;
    const a = /^([A-Z]{1,3})([0-9]{1,7})$/.exec(k);
    if (a) out.add(cellKey(Number(a[2]) - 1 - r0, colNo(a[1]!) - c0));
  }
  return out;
}

export type ClientSheet = { name: string; rows: Aoa; percentCells: PercentCells };
export type ClientSheets = { ok: true; sheets: ClientSheet[] } | ClientUploadError;

/** Reads every sheet's rows (raw values), refusing a file over a limit. A sheet's declared range is checked BEFORE it is
 * expanded (a sparse sheet declared as A1:XFD1048576 would otherwise become rows of empty cells first). */
export function readClientSheets(bytes: Uint8Array, xlsx: ClientSheetJS): ClientSheets {
  if (bytes.length > CLIENT_LIMITS.maxBytes) return { refused: true, reason: 'too-large', message: `the file is ${bytes.length} bytes, above the limit of ${CLIENT_LIMITS.maxBytes}` };
  // W-65: the sheet limit first from the names-only pass, before any sheet is parsed (the after-parse check stays).
  const declared = sheetCountBeforeParse(xlsx, bytes);
  if (overSheetLimit(declared, CLIENT_LIMITS.maxSheets)) return { refused: true, reason: 'too-many-sheets', message: sheetLimitMessage(declared, CLIENT_LIMITS.maxSheets) };
  let wb: { SheetNames: string[]; Sheets: Record<string, unknown> };
  try {
    wb = xlsx.read(bytes, { type: 'array', cellDates: true, cellNF: true, cellText: false, cellFormula: false });
  } catch (err) {
    return { refused: true, reason: 'unreadable', message: `the file could not be read as an Excel workbook (${(err as Error).message})` };
  }
  const names = Array.isArray(wb.SheetNames) ? wb.SheetNames.map((n) => String(n)) : [];
  if (names.length > CLIENT_LIMITS.maxSheets) return { refused: true, reason: 'too-many-sheets', message: sheetLimitMessage(names.length, CLIENT_LIMITS.maxSheets) };
  const sheets: ClientSheet[] = [];
  let cells = 0;
  for (const n of names) {
    const ws = Object.prototype.hasOwnProperty.call(wb.Sheets, n) ? wb.Sheets[n] : undefined;
    const declared = ws ? refArea((ws as Record<string, unknown>)['!ref']) : 0;
    if (cells + declared > CLIENT_LIMITS.maxCells) {
      return { refused: true, reason: 'too-many-cells', message: `the sheet "${n}" declares more cells than the limit of ${CLIENT_LIMITS.maxCells} allows for the workbook` };
    }
    const aoa = ws ? (xlsx.utils.sheet_to_json(ws, { header: 1, raw: true }) as unknown[][]) : [];
    for (const r of aoa) cells += Array.isArray(r) ? r.length : 0;
    if (cells > CLIENT_LIMITS.maxCells) return { refused: true, reason: 'too-many-cells', message: `the workbook has more than ${CLIENT_LIMITS.maxCells} cells` };
    sheets.push({ name: n, rows: aoa, percentCells: ws ? percentCellsOf(ws as Record<string, unknown>) : new Set() });
  }
  return { ok: true, sheets };
}

/** A header cell as comparable text: whitespace collapsed, lower case. */
export function headingKey(v: unknown): string {
  return v == null ? '' : String(v).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Names that differ only in letter case, spacing or punctuation ("ABC PMS - Flexi", "abc pms flexi"). They are REPORTED,
 * never joined: one portfolio under two spellings is joined only through the product-bank pins (Q-80 a), which do not
 * exist yet. Each group lists its distinct spellings in the order first met; groups of one are left out. */
export function nearNameGroups(names: Iterable<string>): string[][] {
  const by = new Map<string, string[]>();
  for (const n of names) {
    const k = n.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (k === '') continue;
    const g = by.get(k);
    if (!g) by.set(k, [n]);
    else if (!g.includes(n)) g.push(n);
  }
  return [...by.values()].filter((g) => g.length > 1);
}
