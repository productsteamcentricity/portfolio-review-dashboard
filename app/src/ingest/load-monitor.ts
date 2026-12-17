// Uploading the month's fund monitor files in section 1 (uploads U-08 MF Monitor Regular, U-09 MF Monitor Direct, U-10
// SIF Monitor; test build 1; OD-11 one parsing path with the monthly pipeline). Each file is read with the sprint 3a
// readers (ingest/vendor/), which give exactly the embedded record shape, so an upload stands in for the embedded block
// of the same name (app/src/data/refdata.ts blockOf): MF_PERF and BENCH_RET from a Regular issue, MF_PERF_DIRECT from a
// Direct issue (its unnamed sheets mapped through the Regular schemes), SIF_PERF from a SIF Monitor.
// Pure: SheetJS is passed in (the vendored 0.20.2, Q-12). A file that is not a workbook,
// breaks a limit, or holds no scheme is refused with the reason; nothing of it is kept.

import type { MonitorBenchmark, MonitorScheme } from './vendor/mf-monitor.ts';
import type { SifScheme } from './vendor/sif-monitor.ts';
import type { PaRecord, PaSheetReport } from './pa-performance.ts';
import type { Aoa } from './vendor/cells.ts';
import { clean, findHeader, headerMap } from './vendor/cells.ts';
import { parseMfMonitor } from './vendor/mf-monitor.ts';
import { parseSifMonitor } from './vendor/sif-monitor.ts';
import { sha256Hex } from '../services/sha256.ts';
import { overSheetLimit, sheetCountBeforeParse, sheetLimitMessage } from './sheet-count.ts';

/** W-190: 'pms-aif' is the PMS/AIF performance workbook (ingest/pa-performance.ts loadPaPerformance; the wiring reads it). */
export type MonitorUploadKind = 'mf-regular' | 'mf-direct' | 'sif' | 'pms-aif';

/** The part of SheetJS the monitor readers use (rows of raw values, dates as Date objects). */
export type MonitorSheetJS = {
  read(data: Uint8Array, opts: Record<string, unknown>): { SheetNames: string[]; Sheets: Record<string, unknown> };
  utils: { sheet_to_json(ws: unknown, opts: Record<string, unknown>): unknown[] };
};

export const MONITOR_LIMITS = { maxBytes: 40 * 1024 * 1024, maxSheets: 150, maxCells: 3_000_000 } as const;

export type MonitorBlocks = {
  MF_PERF?: Record<string, MonitorScheme>;
  MF_PERF_DIRECT?: Record<string, MonitorScheme>;
  BENCH_RET?: Record<string, MonitorBenchmark>;
  SIF_PERF?: Record<string, SifScheme>;
  /** W-190: the PMS/AIF performance workbook's sheets (a sheet absent: the block stays embedded). */
  PMS_PERF?: Record<string, PaRecord>;
  AIF_PERF?: Record<string, PaRecord>;
};

export type LoadedMonitor = {
  kind: MonitorUploadKind;
  fileName: string;
  bytes: number;
  sha256: string;
  /** The data date the file states ("Month End" or the monitor's date cell), as written. */
  date: string;
  schemes: number;
  benchmarks: number;
  blocks: MonitorBlocks;
  /** W-190: a PMS/AIF performance workbook's counts and how each sheet was read. */
  pa?: { pms: number; aif: number; reports: PaSheetReport[] };
};

export type MonitorLoadError = { refused: true; reason: 'too-large' | 'unreadable' | 'too-many-sheets' | 'too-many-cells' | 'not-a-monitor' | 'wrong-slot'; message: string };

export function isMonitorError(x: LoadedMonitor | MonitorLoadError): x is MonitorLoadError {
  return (x as MonitorLoadError).refused === true;
}

/** The cell count of a sheet's declared range ("A1:Z100", or one cell "B7"); 0 when absent or unreadable. */
export function refArea(ref: unknown): number {
  if (typeof ref !== 'string') return 0;
  const m = /^[$]?([A-Za-z]{1,3})[$]?([0-9]{1,7})(?::[$]?([A-Za-z]{1,3})[$]?([0-9]{1,7}))?$/.exec(ref.trim());
  if (!m) return 0;
  const col = (s: string): number => [...s.toUpperCase()].reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0);
  const c1 = col(m[1]!), r1 = Number(m[2]);
  const c2 = m[3] ? col(m[3]) : c1, r2 = m[4] ? Number(m[4]) : r1;
  return (Math.abs(c2 - c1) + 1) * (Math.abs(r2 - r1) + 1);
}

const KIND_TEXT: Readonly<Record<MonitorUploadKind | 'mf', string>> ={ 'mf-regular': 'an MF Monitor (Regular)', 'mf-direct': 'an MF Monitor (Direct)', sif: 'a SIF Monitor', mf: 'an MF Monitor', 'pms-aif': 'a PMS/AIF performance file' };

/**
 * What the file itself shows about its kind (KI-076, OD-11 "slot type checked"), or null when it shows nothing reliable.
 * The marks are this build's own test, not a reading of the vendor's documentation: they were taken from the parsers
 * (ingest/vendor/mf-monitor.ts, sif-monitor.ts), the synthetic monitors of the tests (tests/fixtures/make-monitors.ts) and
 * the keys of the built-in data (SIF_PERF has returns for 1 day, 1 week, 1 month, 3 months and since inception and none for
 * 1 year; MF_PERF has 1 year):
 *   - a SIF Monitor has a "1 Day" or "1 Week" column in its scheme header, an MF Monitor a "1 Year" (or longer) column;
 *   - of the MF issues, a Direct one names its schemes "...-Direct Plan", a Regular one "...-Reg(G)": the larger count wins
 *     (built-in blocks: MF_PERF_DIRECT 1715 against 0, MF_PERF 1445 against 13), a tie or none tells nothing.
 * 'mf' is an MF Monitor whose plan cannot be told.
 */
export function monitorKindShown(sheetNames: readonly string[], getAoa: (sheet: string) => Aoa | undefined): MonitorUploadKind | 'mf' | null {
  return kindOfMarks(monitorMarks(sheetNames, getAoa));
}

/** The return headers that mark a kind, as the file writes them in the vendor's case. */
const SIF_HEADERS = ['1 Day', '1 Week'] as const;
const MF_HEADERS = ['1 Year', '2 Years', '3 Years', '5 Years', '10 Years'] as const;
type MonitorMarks = { sif: string[]; mf: string[]; direct: number; regular: number };

/** The marks of monitorKindShown, as seen in the file: the headers found and the two plan counts. */
function monitorMarks(sheetNames: readonly string[], getAoa: (sheet: string) => Aoa | undefined): MonitorMarks {
  const sif = new Set<string>(), mf = new Set<string>();
  let direct = 0, regular = 0;
  for (const sh of sheetNames) {
    const rows = getAoa(sh);
    if (!rows || !rows.length) continue;
    const h = findHeader(rows);
    if (h < 0) continue;
    const m = headerMap(rows[h]);
    for (const x of SIF_HEADERS) if (m.has(x.toLowerCase())) sif.add(x);
    for (const x of MF_HEADERS) if (m.has(x.toLowerCase())) mf.add(x);
    for (let i = h + 1; i < rows.length; i++) {
      const nm = clean((rows[i] ?? [])[0]);
      if (/-Direct Plan$/i.test(nm)) direct++;
      else if (/-Reg(?![a-z])/i.test(nm)) regular++;
    }
  }
  return { sif: SIF_HEADERS.filter((x) => sif.has(x)), mf: MF_HEADERS.filter((x) => mf.has(x)), direct, regular };
}

function kindOfMarks(k: MonitorMarks): MonitorUploadKind | 'mf' | null {
  const sifMark = k.sif.length > 0, mfMark = k.mf.length > 0;
  if (sifMark && !mfMark) return 'sif';
  if (mfMark && !sifMark) return k.direct > k.regular ? 'mf-direct' : k.regular > k.direct ? 'mf-regular' : 'mf';
  return null;
}

/** What a wrong-slot refusal says was seen (A28 item 6b): the first marking return header of each kind found, the absence of
 * the other kind's, and for an MF Monitor the two plan counts. */
function marksSeen(k: MonitorMarks, shown: MonitorUploadKind | 'mf'): string {
  const cols = shown === 'sif'
    ? `${k.sif.map((x) => `a "${x}"`).join(' and ')} return column, no "1 Year" or longer`
    : `a "${k.mf[0]}" return column, no "1 Day" or "1 Week"`;
  const plans = shown === 'sif' ? '' : `; ${k.direct} scheme names ending "-Direct Plan" and ${k.regular} ending "-Reg"`;
  return `seen in the file: ${cols}${plans}`;
}

/** Reads one monitor file. `regular` (the Regular schemes in use) maps a Direct issue's unnamed sheets. */
export function loadMonitor(kind: MonitorUploadKind, bytes: Uint8Array, fileName: string, xlsx: MonitorSheetJS, regular?: Readonly<Record<string, MonitorScheme>>): LoadedMonitor | MonitorLoadError {
  if (bytes.length > MONITOR_LIMITS.maxBytes) return { refused: true, reason: 'too-large', message: `the file is ${bytes.length} bytes, above the limit of ${MONITOR_LIMITS.maxBytes}` };
  // W-65: the sheet limit first from the names-only pass, before any sheet is parsed (the after-parse check stays).
  const declared = sheetCountBeforeParse(xlsx, bytes);
  if (overSheetLimit(declared, MONITOR_LIMITS.maxSheets)) return { refused: true, reason: 'too-many-sheets', message: sheetLimitMessage(declared, MONITOR_LIMITS.maxSheets) };
  let wb: { SheetNames: string[]; Sheets: Record<string, unknown> };
  try {
    wb = xlsx.read(bytes, { type: 'array', cellDates: true, cellNF: false, cellText: false, cellFormula: false });
  } catch (err) {
    return { refused: true, reason: 'unreadable', message: `the file could not be read as an Excel workbook (${(err as Error).message})` };
  }
  const names = Array.isArray(wb.SheetNames) ? wb.SheetNames.map((n) => String(n)) : [];
  if (names.length > MONITOR_LIMITS.maxSheets) return { refused: true, reason: 'too-many-sheets', message: sheetLimitMessage(names.length, MONITOR_LIMITS.maxSheets) };
  const rows = new Map<string, Aoa>();
  let cells = 0;
  for (const n of names) {
    const ws = Object.prototype.hasOwnProperty.call(wb.Sheets, n) ? wb.Sheets[n] : undefined;
    /* CHAT-008 N2: a sheet's declared range is checked BEFORE sheet_to_json expands it, since a sparse sheet declared as
       A1:XFD1048576 would be expanded into rows of empty cells first */
    const declared = ws ? refArea((ws as Record<string, unknown>)['!ref']) : 0;
    if (cells + declared > MONITOR_LIMITS.maxCells) {
      return { refused: true, reason: 'too-many-cells', message: `the sheet "${n}" declares more cells than the limit of ${MONITOR_LIMITS.maxCells} allows for the workbook` };
    }
    const aoa = ws ? (xlsx.utils.sheet_to_json(ws, { header: 1, raw: true }) as unknown[][]) : [];
    for (const r of aoa) cells += Array.isArray(r) ? r.length : 0;
    if (cells > MONITOR_LIMITS.maxCells) return { refused: true, reason: 'too-many-cells', message: `the workbook has more than ${MONITOR_LIMITS.maxCells} cells` };
    rows.set(n, aoa);
  }
  const getAoa = (s: string): Aoa | undefined => rows.get(s);
  const marks = monitorMarks(names, getAoa);
  const shown = kindOfMarks(marks);
  // W-190: the PMS/AIF performance workbook is read by its own reader (ingest/pa-performance.ts) in its own slot
  if (kind === 'pms-aif') {
    return shown !== null && shown !== 'mf'
      ? { refused: true, reason: 'wrong-slot', message: `this looks like ${KIND_TEXT[shown]}, not ${KIND_TEXT[kind]}: pick it in the slot for ${KIND_TEXT[shown]}; ${marksSeen(marks, shown)}` }
      : { refused: true, reason: 'not-a-monitor', message: 'the PMS/AIF performance file is read by its own reader' };
  }
  if (shown === null && names.some((n) => /^(pms|aif)$/i.test(n.trim()))) {
    return { refused: true, reason: 'wrong-slot', message: `this looks like ${KIND_TEXT['pms-aif']} (it has a sheet named PMS or AIF), not ${KIND_TEXT[kind]}: pick it in the slot for PMS/AIF performance` };
  }
  if (shown !== null && shown !== kind && !(shown === 'mf' && kind !== 'sif')) {
    return { refused: true, reason: 'wrong-slot', message: `this looks like ${KIND_TEXT[shown]}, not ${KIND_TEXT[kind]}: pick it in the slot for ${KIND_TEXT[shown]}; ${marksSeen(marks, shown)}` };
  }
  const base = { kind, fileName, bytes: bytes.length, sha256: sha256Hex(bytes) };
  if (kind === 'sif') {
    const p = parseSifMonitor(names, getAoa);
    const n = Object.keys(p.schemes).length;
    if (n === 0) return { refused: true, reason: 'not-a-monitor', message: `no SIF scheme was found: is this ${KIND_TEXT[kind]}?` };
    return { ...base, date: p.date, schemes: n, benchmarks: 0, blocks: { SIF_PERF: p.schemes } };
  }
  const p = parseMfMonitor(names, getAoa, kind === 'mf-direct' ? regular : undefined);
  const n = Object.keys(p.schemes).length;
  if (n === 0) return { refused: true, reason: 'not-a-monitor', message: `no fund scheme was found: is this ${KIND_TEXT[kind]}?` };
  const blocks: MonitorBlocks = kind === 'mf-regular' ? { MF_PERF: p.schemes, BENCH_RET: p.benchmarks } : { MF_PERF_DIRECT: p.schemes };
  return { ...base, date: p.date, schemes: n, benchmarks: kind === 'mf-regular' ? Object.keys(p.benchmarks).length : 0, blocks };
}
