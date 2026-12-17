// Two synthetic families for the family-switch tests (W-9, U-50): "Zulu" (ZQ1- markers) and "Yankee" (ZY2- markers), the
// files each is loaded with, and the readers that turn the store's state, the browser storage and every exported file into
// text a marker search can read. Nothing here is real: every client, folio, distributor and file name is invented, and each
// marker is letters, digits and a hyphen only (no "&", space or quote), so raw XML holds it in one piece. The equity funds
// are public scheme names of the committed reference data (as w-08's THREE book), so the overlap has pairs; they are the
// same in both families and are no marker.

import fs from 'node:fs';
import path from 'node:path';
import type { BookRow } from '../fixtures/make-books.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { AcceptedPack } from '../../app/src/ingest/screener-pack/types.ts';
import type { LogoAsset, ScreenerPort } from '../../app/src/ui/wiring.ts';
import type { NodeWiring } from './node-wiring.ts';
import { FILE_BLOCK_TEXT, nodeWiring } from './node-wiring.ts';
import { loadSheetJS, REPO } from './sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow, committedLookthroughSources } from './lookthrough.ts';
import { committedMatchContext } from './match-blocks.ts';
import { SOA_HEADER, alphaRows } from '../fixtures/make-client-uploads.ts';
import { FUND_HEADER, BENCH_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { directMonitor, regularMonitor, type Workbook } from '../fixtures/make-monitors.ts';
import { unzip, partText } from './unzip.ts';
import { readXlsx, sheetTable } from './xlsx-read.ts';
import { slideInventory } from './slide-inventory.ts';
import { loadPptxGenJS } from './pptxgenjs.ts';
import { dayToExcelSerial, formatDay, ymdToDay } from '../../app/src/engine/dates.ts';
import { sha256Hex } from '../../app/src/services/sha256.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { vendorHoldingsClassOf, lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import { sameNameAsEmbedded } from '../../app/src/views/client-upload-report.ts';
import { builtInLogos } from '../../app/src/views/logo.ts';
import { createScreenerStore, memoryBackend } from '../../app/src/services/screener-store.ts';
import { currentPackOf } from '../../app/src/data/performance-sources.ts';
import { fixedClock } from '../../app/src/services/clock.ts';

// ---- the families --------------------------------------------------------------------------------------------------------
const CR = 1e7;
const EQ = committedLookthroughSources().EQUITY_ANALYTICS as Record<string, { pcls?: string }>;
const KEYS = Object.keys(EQ).sort();
/** Public scheme names of the reference data (no marker): an AIF and two mutual funds with a look-through each. */
export const AIF_NAME = KEYS.find((k) => EQ[k]!.pcls === 'AIF')!;
export const MF_NAME = KEYS.find((k) => EQ[k]!.pcls === undefined && /Large Cap Fund-Reg\(G\)/.test(k))!;
export const MF2_NAME = KEYS.find((k) => EQ[k]!.pcls === undefined && /Flexi Cap Fund-Reg\(G\)/.test(k) && k !== MF_NAME)!;

export type FamilyDef = {
  /** The marker prefix every invented name of the family starts with. */
  prefix: string;
  baseFileName: string;
  clientOne: string;
  clientTwo: string;
  dist: string;
  pms: string;
  folios: readonly string[];
  /** Rupee values, chosen so that no value of one family is a value of the other. */
  values: readonly number[];
  purchase: readonly [number, number, number];
};

const familyDef = (p: string, values: readonly number[], purchase: readonly [number, number, number]): FamilyDef => ({
  prefix: `${p}-`, baseFileName: `${p.toLowerCase()}-family.xlsx`, clientOne: `${p}-CLIENT-ONE`, clientTwo: `${p}-CLIENT-TWO`,
  dist: `${p}-DIST`, pms: `${p}-PMS`, folios: [1, 2, 3, 4].map((i) => `${p}-F00${i}`), values, purchase,
});

/** Family 1, "Zulu": label, client label, statement, typed date, IRR file and observation edit are all its own. */
export const ZULU = familyDef('ZQ1', [1.1357913 * CR, 2.2468024 * CR, 3.3579135 * CR, 1.4680246 * CR], [2024, 3, 11]);
/** Family 2, "Yankee": the same shape; no statement, no IRR file, no label typed. */
export const YANKEE = familyDef('ZY2', [1.0246802 * CR, 2.1357913 * CR, 3.2468024 * CR, 1.3579135 * CR], [2023, 7, 19]);

/** The analyst's inputs of family 1 that no other place uses. */
export const ZQ1_FAMILY_LABEL = 'ZQ1-FAMILY';
export const ZQ1_CLIENT_LABEL = 'ZQ1-CLABEL';
export const ZQ1_EDIT_TEXT = 'ZQ1-EDIT this observation was reworded by the analyst.';
export const ZQ1_IRR_FILE = 'zq1-irr.xlsx';
export const ZQ1_STATEMENT_FILE = 'zq1-statement.xlsx';
/** The typed statement date: 17 Aug 2026 (by hand: 15 Nov 2026 is day 20772, w-81; 90 days earlier is 20682; the Excel serial
 * adds 25569: 46251). */
export const ZQ1_DAY = ymdToDay(2026, 8, 17)!;
export const ZQ1_DAY_TEXT = formatDay(ZQ1_DAY);
export const ZQ1_DAY_SERIAL = dayToExcelSerial(ZQ1_DAY);

/** The base file: client one holds the PMS and a mutual fund, client two the AIF and a second mutual fund (two funds a scope). */
export function baseBytes(f: FamilyDef): Uint8Array {
  const row = (name: string, product: string, i: number, client: string): BookRow => bookRow({
    name, asset: 'Equity', product, mv: f.values[i]!, folio: f.folios[i]!, client, dist: f.dist, purchase: f.purchase,
  });
  return bookBytes(loadSheetJS(), [
    row(f.pms, 'PMS', 0, f.clientOne),
    row(MF_NAME, 'Mutual Funds', 1, f.clientOne),
    row(AIF_NAME, 'AIF', 2, f.clientTwo),
    row(MF2_NAME, 'Mutual Funds', 3, f.clientTwo),
  ]);
}

const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
export function xlsxOf(names: readonly string[], sheets: Record<string, unknown[][]>, dates = false): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const n of names) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(sheets[n] ?? [], dates ? { cellDates: true } : {}), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx', ...(dates ? { cellDates: true } : {}) }));
}

/** The PMS statement of family 1 (the look-through of its PMS). */
export const statementBytes = (f: FamilyDef): Uint8Array => xlsxOf(['Statement'], { Statement: [SOA_HEADER, ...alphaRows(f.pms)] });

/** The transactions (IRR) file of family 1, over its own client, instrument, folio and distributor names. */
export function irrBytes(f: FamilyDef): Uint8Array {
  return toWorkbook(loadSheetJS(), [
    { name: 'SI Xirr', rows: [
      FUND_HEADER,
      fundRow(f.clientOne, MF_NAME, f.folios[1]!, 'Equity', dateCell(2024, 3, 11), 'Purchase', null, 50, -10000, f.dist),
      fundRow(f.clientOne, MF_NAME, f.folios[1]!, 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 12500, f.dist),
      fundRow(f.clientTwo, MF2_NAME, f.folios[3]!, 'Equity', dateCell(2024, 6, 3), 'SIP', null, 20, -20000, f.dist),
      fundRow(f.clientTwo, MF2_NAME, f.folios[3]!, 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 23900, f.dist),
    ] },
    { name: 'SI Bmxirr', rows: [
      BENCH_HEADER,
      [f.clientOne, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2024, 3, 11), 'Sample Index 1', -10000],
      [f.clientOne, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2026, 9, 30), 'Sample Index 1', 12100],
    ] },
  ]);
}

/** The month's monitors (not family data): neutral file names and the fixtures' invented schemes. */
const monitorBytes = (w: Workbook): Uint8Array => xlsxOf(w.names, w.sheets, true);
export const MONITORS = (): Array<{ kind: 'mf-regular' | 'mf-direct'; fileName: string; bytes: Uint8Array }> => [
  { kind: 'mf-regular', fileName: 'monitor-regular.xlsx', bytes: monitorBytes(regularMonitor()) },
  { kind: 'mf-direct', fileName: 'monitor-direct.xlsx', bytes: monitorBytes(directMonitor()) },
];

/** A synthetic MF Screener data pack (w-08 step 6's shape; neutral names, no marker). */
export function pack(cycle: string): AcceptedPack {
  const bytes = new TextEncoder().encode(JSON.stringify({ records: [{ scheme_code: 700002, returns: { return_1y_pct: 10, return_3y_pct: 12.5, return_5y_pct: null, returns_as_on_date: '2026-10-31' }, status: {} }] }));
  return {
    summary: { sha256: sha256Hex(new TextEncoder().encode(`w86-${cycle}`)), fileName: `synthetic_${cycle}.zip`, kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle,
      exporterVersion: null, counts: { 'funds.json': 1 }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: '2026-10-31' }, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: 1 }],
    validationReport: null,
  };
}

/** The Screener port over an in-memory backend (the IndexedDB store's stand-in), whose maps the tests read. */
export function screenerPort(): { port: ScreenerPort; backend: ReturnType<typeof memoryBackend>; offer(p: AcceptedPack): void } {
  const backend = memoryBackend();
  const packs = createScreenerStore(backend, { now: fixedClock('2026-12-07T10:00:00Z'), sha256: sha256Hex });
  let next: AcceptedPack | null = null;
  const port: ScreenerPort = {
    intake: async () => { await packs.offer(next!); return { status: 'stored' } as never; },
    state: () => packs.state(),
    removeCurrent: () => packs.removeCurrent(),
    currentPack: () => currentPackOf(packs),
  };
  return { port, backend, offer: (p) => { next = p; } };
}

/** The built-in logos of the page (app/src/config/brand-logos.json, as main.tsx reads them). */
export function pageLogos(): LogoAsset[] {
  const brand = JSON.parse(fs.readFileSync(path.join(REPO, 'app/src/config/brand-logos.json'), 'utf8')) as { logos: Array<{ id: string; label: string; dataUri: string }> };
  return builtInLogos(brand.logos);
}

// ---- the wiring: as ui/wiring.ts composes it -------------------------------------------------------------------------------
/** A save the browser would have made: the wrapper records it only once the browser's own check (stillCurrent) passed. */
export type Saved = { kind: 'pptx' | 'xlsx'; fileName: string; bytes: Uint8Array };

/** The Node wiring with the client-upload hooks (as w-03 and w-08) and the browser's check before saving on the two single-file
 * exports (ui/wiring.ts exportDeck, exportWorkbook: one turn of the event loop between the build and the check). */
export function familyWiring(): { w: NodeWiring; saved: Saved[] } {
  const base = nodeWiring();
  const xlsx = loadSheetJS() as unknown as ClientSheetJS;
  const saved: Saved[] = [];
  const w: NodeWiring = {
    ...base,
    loadSoa: (b, f) => loadSoaLookthrough(b, f, xlsx, vendorHoldingsClassOf(FILE_BLOCK_TEXT)), // W-190, as ui/wiring.ts
    loadBonds: (b, f) => loadBonds(b, f, xlsx),
    clientUploadsMerge: (u) => {
      const embedded = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT)!;
      const { sources: _s, ...meta } = withClientUploads(embedded, u.soa, u.bonds, uploadDateOf(u));
      return { ...meta, sameName: sameNameAsEmbedded(meta.added, embedded) };
    },
    lookthrough: (review, overrides, uploads) => {
      if (!uploads) return base.lookthrough!(review, overrides);
      const sources = withClientUploads(lookthroughSourcesFrom(overrides, FILE_BLOCK_TEXT)!, uploads.soa, uploads.bonds, uploadDateOf(uploads)).sources;
      const ctx = buildLookthroughContext(sources, committedMatchContext(overrides));
      return lookthroughForReview(review, ctx, { ratingMap: ratingMapForLookthrough(FILE_BLOCK_TEXT), amcCapPct: AMC_CAP_PCT });
    },
    exportDeck: async (review, vm, logo, stillCurrent) => {
      const r = await base.exportDeck(review, vm, logo);
      await Promise.resolve();
      if (stillCurrent && !stillCurrent()) return null;
      saved.push({ kind: 'pptx', fileName: base.last.pptx!.fileName, bytes: base.last.pptx!.bytes });
      return r;
    },
    exportWorkbook: async (review, vm, returns, extra, stillCurrent) => {
      const r = await base.exportWorkbook(review, vm, returns, extra);
      await Promise.resolve();
      if (stillCurrent && !stillCurrent()) return null;
      saved.push({ kind: 'xlsx', fileName: base.last.xlsx!.fileName, bytes: base.last.xlsx!.bytes });
      return r;
    },
    exportFrameDeck: async (input, req, logo, stillCurrent) => {
      const out = await base.exportFrameDeck!(input, req, logo, stillCurrent);
      if (out.kind === 'deck') saved.push({ kind: 'pptx', fileName: base.last.pptx!.fileName, bytes: base.last.pptx!.bytes });
      return out;
    },
  };
  return { w, saved };
}

// ---- turning state and files into searchable text -----------------------------------------------------------------------
/** Every string, key and number of a value, with its path: objects, arrays, Maps, Sets and bytes (as Latin-1 text). The store
 * exports no walker of its own (store.ts contentOf is private), so this one is local. Functions are skipped. */
export function walk(x: unknown, at = '$', out: Array<{ path: string; text: string; num?: number }> = [], seen = new Set<object>()): typeof out {
  if (x === null || x === undefined) return out;
  if (typeof x === 'string') { out.push({ path: at, text: x }); return out; }
  if (typeof x === 'number') { out.push({ path: at, text: String(x), num: x }); return out; }
  if (typeof x === 'boolean' || typeof x === 'bigint' || typeof x === 'symbol' || typeof x === 'function') return out;
  if (seen.has(x as object)) return out;
  seen.add(x as object);
  if (x instanceof Uint8Array) { out.push({ path: at, text: Buffer.from(x).toString('latin1') }); return out; }
  if (x instanceof Map) { for (const [k, v] of x) { walk(k, `${at}<key>`, out, seen); walk(v, `${at}[${String(k)}]`, out, seen); } return out; }
  if (x instanceof Set) { let i = 0; for (const v of x) walk(v, `${at}{${i++}}`, out, seen); return out; }
  if (Array.isArray(x)) { x.forEach((v, i) => walk(v, `${at}[${i}]`, out, seen)); return out; }
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) { out.push({ path: `${at}.${k}<key>`, text: k }); walk(v, `${at}.${k}`, out, seen); }
  return out;
}

/** The places where a text marker or an exact number is found. */
export function hits(x: unknown, texts: readonly string[], nums: readonly number[] = []): string[] {
  const out: string[] = [];
  for (const e of walk(x)) {
    for (const t of texts) if (e.text.includes(t)) out.push(`${e.path}: "${t}"`);
    if (e.num !== undefined && nums.includes(e.num)) out.push(`${e.path}: ${e.num}`);
  }
  return out;
}

/** Every part of an Office file that is text (XML, rels) by its raw text; binary parts (images, embedded workbooks) are not. */
export function textParts(bytes: Uint8Array): Record<string, string> {
  const z = unzip(bytes);
  return Object.fromEntries([...z.files.keys()].filter((n) => /\.(xml|rels)$/i.test(n)).map((n) => [n, partText(z, n)]));
}

/** A workbook: its text parts (sharedStrings, sheets, docProps) and every cell of every sheet (readXlsx: the cell values). */
export type BookText = { parts: Record<string, string>; cells: Array<{ at: string; v: unknown }> };
export function bookText(bytes: Uint8Array): BookText {
  const wb = readXlsx(bytes);
  const cells: BookText['cells'] = [];
  for (const sh of wb.sheets) sheetTable(sh).forEach((r, i) => r.forEach((v, j) => { if (v !== null && v !== '') cells.push({ at: `${sh.name}!R${i + 1}C${j + 1}`, v }); }));
  return { parts: textParts(bytes), cells };
}

/** An embedded chart workbook: its text parts and every cell. tests/helpers/xlsx-read.ts readXlsx needs a full styles part
 * (borders, cellXfs), which the chart library's small workbooks do not have, so their cells are read by SheetJS (read only). */
function chartBookText(bytes: Uint8Array): BookText {
  const S = loadSheetJS() as unknown as { read(b: Uint8Array, o: Record<string, unknown>): { SheetNames: string[]; Sheets: Record<string, unknown> }; utils: { sheet_to_json(ws: unknown, o: Record<string, unknown>): unknown[][] } };
  const wb = S.read(bytes, { type: 'array' });
  const cells: BookText['cells'] = [];
  for (const name of wb.SheetNames) {
    S.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }).forEach((r, i) => r.forEach((v, j) => { if (v !== null && v !== '') cells.push({ at: `${name}!R${i + 1}C${j + 1}`, v }); }));
  }
  return { parts: textParts(bytes), cells };
}

/** A deck: its text parts (slides, notes, rels, docProps core and app), each embedded chart workbook as a workbook, and each
 * slide's notes and table text by the slide inventory. */
export type DeckText = { parts: Record<string, string>; embedded: Record<string, BookText>; slides: Array<{ index: number; notes: string; tables: string }> };
export async function deckText(bytes: Uint8Array): Promise<DeckText> {
  const z = unzip(bytes);
  const embedded: Record<string, BookText> = {};
  for (const n of z.files.keys()) if (/^ppt\/embeddings\/.+\.xlsx$/i.test(n)) embedded[n] = chartBookText(z.files.get(n)!);
  const inv = await slideInventory(bytes, loadPptxGenJS().JSZip as never);
  const slides = inv.slides.map((s) => ({ index: s.index, notes: s.notes, tables: s.tables.map((t) => t.rows.map((r) => r.cells.map((c) => c.text).join('\t')).join('\n')).join('\n\n') }));
  return { parts: textParts(bytes), embedded, slides };
}

/** Where a deck or workbook holds a text marker or a number cell (cells of the workbook and of each embedded workbook). */
export function fileHits(t: DeckText | BookText, texts: readonly string[], nums: readonly number[] = []): string[] {
  const out: string[] = [];
  const scanParts = (where: string, parts: Record<string, string>): void => {
    for (const [n, s] of Object.entries(parts)) for (const m of texts) if (s.includes(m)) out.push(`${where}${n}: "${m}"`);
  };
  const scanCells = (where: string, cells: BookText['cells']): void => {
    for (const c of cells) {
      for (const m of texts) if (typeof c.v === 'string' && c.v.includes(m)) out.push(`${where}${c.at}: "${m}"`);
      if (typeof c.v === 'number' && nums.includes(c.v)) out.push(`${where}${c.at}: ${c.v}`);
    }
  };
  scanParts('', t.parts);
  if ('cells' in t) scanCells('', t.cells);
  if ('embedded' in t) {
    for (const [n, b] of Object.entries(t.embedded)) { scanParts(`${n}>`, b.parts); scanCells(`${n}>`, b.cells); }
    for (const s of t.slides) for (const m of texts) {
      if (s.notes.includes(m)) out.push(`slide ${s.index} notes: "${m}"`);
      if (s.tables.includes(m)) out.push(`slide ${s.index} tables: "${m}"`);
    }
  }
  return out;
}

/** The SHA-256 of bytes, for the file fingerprints that are markers too. */
export const shaOf = (b: Uint8Array): string => sha256Hex(b);
