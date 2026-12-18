// covers: E-09 E-10 U-11 U-12 (ticket W190, decision D221)
// W-190 (D221 items 4 and 5): the vendor's holdings sheet in the PMS/AIF statement slot and the vendor Debt Analytics sheet in
// the bonds slot, on synthetic files. Parity with the live page's positional readers (index.html 09_parsers.js parsePMS
// "holdings" mode, parseDebtSide) on the same workbook; hand-worked answers:
//   - holdings sheet, fractions (largest 0.4, at most 1.5): Vela Quality Strategy holds 0.4 / 0.3 / 0.2 / TREPS 0.1, read as
//     40 / 30 / 20 / 10: market cap Large 70, Small 20, Others (cash) 10; a Debt row is not read;
//   - Debt Analytics: "DELTA Corporate Bond Fund-Reg(G)" is the embedded "Delta Corporate Bond Fund-Reg(G)" once normalised:
//     it replaces that record at its key (AAA 50, SOV 50); the debt holding of that fund reads it, marked as an upload, date
//     not stated; "Vela New Debt Fund" is added under its own name; a name two embedded funds share is not used.
// Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { loadLegacyEngine, refdataBlock } from '../../helpers/legacy-engine.ts';
import { ANALYTICS_HEADER, row } from '../../fixtures/make-analytics.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { loadSoaLookthrough, VENDOR_NO_CLASS_TEXT, type LoadedSoa } from '../../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds, type LoadedBonds } from '../../../app/src/ingest/bonds.ts';
import { isClientUploadError, type ClientSheetJS } from '../../../app/src/ingest/client-workbook.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block, type LookthroughSources } from '../../../app/src/engine/lookthrough/provider.ts';
import { DEBT_AMBIGUOUS_TEXT, DEBT_HYBRID_TEXT, DEBT_SAME_TEXT, DEBT_SHADOWED_TEXT, withClientUploads } from '../../../app/src/engine/lookthrough/client-uploads.ts';
import { vendorHoldingsClassOf } from '../../../app/src/data/lookthrough-sources.ts';

const X = loadSheetJS() as unknown as ClientSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer; read(d: Uint8Array, o: Record<string, unknown>): { SheetNames: string[]; Sheets: Record<string, unknown> } };
const xlsx = loadSheetJS();
const bytesOf = (rows: unknown[][], name = 'Sheet1'): Uint8Array => {
  const wb = X.utils['book_new']!();
  X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), name);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
};
const liveRows = (b: Uint8Array): { names: string[]; get: (s: string) => unknown[][] } => {
  const wb = X.read(b, { type: 'array', cellDates: true });
  return { names: wb.SheetNames, get: (s) => X.utils['sheet_to_json']!(wb.Sheets[s], { header: 1, raw: true }) as unknown[][] };
};
type Parsers = { parsePMS(n: string[], g: (s: string) => unknown[][]): { mode: string; EQUITY_ANALYTICS: Record<string, Record<string, unknown>> }; parseDebtSide(aoa: unknown[][]): Record<string, Record<string, unknown>> };
const P = (loadLegacyEngine() as unknown as { E: { parsers: Parsers } }).E.parsers;
const pick = (o: Record<string, unknown>, ks: readonly string[]): string => JSON.stringify(Object.fromEntries(ks.map((k) => [k, o[k]])));

const S = 'Vela Quality Strategy';
const holdingsSheet = (): unknown[][] => [ANALYTICS_HEADER,
  row({ scheme: S, company: 'Vela Bank Ltd.', hold: 0.4, sector: 'Bank', asset: 'Equity', mcap: 'Large Cap' }),
  row({ scheme: S, company: 'Vela Soft Ltd.', hold: 0.3, sector: 'IT', asset: 'Equity', mcap: 'Large Cap' }),
  row({ scheme: S, company: 'Vela Small Ltd.', hold: 0.2, sector: 'Capital Goods', asset: 'Equity', mcap: 'Small Cap' }),
  row({ scheme: S, company: 'TREPS', hold: 0.1, sector: 'Others', asset: 'Equity', mcap: 'Large Cap' }),
  row({ scheme: S, company: '7.18% GOI 2033', hold: 0.05, sector: 'Sovereign', asset: 'Debt' }),
  row({ scheme: 'Vela Unknown Strategy', company: 'Vela Bank Ltd.', hold: 1, sector: 'Bank', asset: 'Equity', mcap: 'Large Cap' }),
];
/** A synthetic page: one PMS strategy of that name in the PMS table. */
const PAGE: Record<string, unknown> = { PMS_PERF: { [S]: { r: {} } }, AIF_PERF: { 'Vela Long Short Fund': { r: {} } }, EQUITY_ANALYTICS: {} };
const pageText = (id: string): string | null => { const n = id.replace(/^refdata-/, ''); return n in PAGE ? JSON.stringify(PAGE[n]) : null; };

describe('the vendor holdings sheet in the PMS/AIF statement slot', () => {
  const b = bytesOf(holdingsSheet());
  const got = loadSoaLookthrough(b, 'holdings.xlsx', X, vendorHoldingsClassOf(pageText));

  test('parity with the live parsePMS holdings mode (fractions x100, the Equity rows), to the digit', () => {
    assert.ok(!isClientUploadError(got), JSON.stringify(got));
    const { names, get } = liveRows(b);
    const live = P.parsePMS(names, get);
    assert.equal(live.mode, 'holdings');
    const keys = ['mcap', 'sector', 'stocks', 'weight'] as const;
    assert.equal(pick((got as LoadedSoa).records[S] as never, keys), pick(live.EQUITY_ANALYTICS[S]!, keys));
  });

  test('hand-worked: Large 70, Small 20, Others 10; weight 100; marked as the upload, class PMS from the PMS table', () => {
    const r = (got as LoadedSoa).records[S]!;
    assert.deepEqual({ ...r.mcap }, { 'Large Cap': 70, 'Small Cap': 20, Others: 10 });
    assert.equal(r.weight, 100);
    assert.deepEqual([r.uploaded, r.pcls], [true, 'PMS']);
    const rep = (got as LoadedSoa).report;
    assert.deepEqual(rep.vendor, { fractions: true });
    assert.deepEqual(rep.unreadable, [{ scheme: 'Vela Unknown Strategy', reason: VENDOR_NO_CLASS_TEXT }]);
  });

  test('percent figures (largest above 1.5) are read as typed', () => {
    const rows = holdingsSheet().map((r, i) => (i === 0 ? r : r.map((x, j) => (j === 3 ? (x as number) * 100 : x))));
    const g = loadSoaLookthrough(bytesOf(rows), 'h.xlsx', X, vendorHoldingsClassOf(pageText)) as LoadedSoa;
    assert.equal(g.report.vendor!.fractions, false);
    assert.equal(pick(g.records[S] as never, ['mcap', 'sector', 'stocks', 'weight']), pick((got as LoadedSoa).records[S] as never, ['mcap', 'sector', 'stocks', 'weight']));
  });

  test('without the class rule (the statement reader alone) the holdings sheet is refused as before', () => {
    const r = loadSoaLookthrough(b, 'h.xlsx', X);
    assert.ok(isClientUploadError(r));
  });
});

// ---- the vendor Debt Analytics sheet in the bonds slot ----

const CR = 1e7;
const D = 'Delta Corporate Bond Fund-Reg(G)';
const DEBT: Block = {
  [D]: { sector: { Finance: 100 }, rating: { AAA: 100 }, issuer: { 'Omega Finance Ltd.': 100 } },
  'Vela Dual Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AA: 100 }, issuer: { 'Omega Finance Ltd.': 100 } }, // two records of one plan
  'VELA DUAL FUND-Reg(G)': { sector: { Finance: 100 }, rating: { AA: 100 }, issuer: { 'Omega Finance Ltd.': 100 } },
};
const MF_PERF: Block = { [D]: { debt: { YTM: 7, ModDur: 3 } } };
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET: {}, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const sources = (): LookthroughSources => ({ EQUITY_ANALYTICS: {}, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: DEBT, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF, asOn: {} });
const debtSheet = (): unknown[][] => [ANALYTICS_HEADER,
  row({ scheme: 'DELTA Corporate Bond Fund-Reg(G)', company: '7.18% GOI 2033', hold: 50, sector: 'Sovereign', asset: 'Debt', rating: 'SOV', basket: 'SOV' }),
  row({ scheme: 'DELTA Corporate Bond Fund-Reg(G)', company: '8.5% Omega Finance Ltd SR-XXV 15-Mar-2030', issuer: 'Omega Finance Ltd.', hold: 50, sector: 'Finance', asset: 'Debt', basket: 'AAA' }),
  row({ scheme: 'Vela New Debt Fund', company: 'TREPS', hold: 100, asset: 'Others' }),
  row({ scheme: 'Vela Dual Fund-Reg(G)', company: 'TREPS', hold: 100, asset: 'Others' }),
];
let folio = 0;
function debtHolding(name: string) {
  const book: BookRow[] = [bookRow({ name, asset: 'Debt', mv: CR, folio: `W${++folio}` })];
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  return resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included')[0]!;
}

describe('the vendor Debt Analytics sheet in the bonds slot', () => {
  const b = bytesOf(debtSheet());
  const got = loadBonds(b, 'debt.xlsx', X) as LoadedBonds;

  test('parity with the live parseDebtSide on the same workbook (sector, rating, issuer), to the digit', () => {
    assert.equal(got.report.layout, 'vendor');
    const { names, get } = liveRows(b);
    const live = P.parseDebtSide(get(names[0]!));
    for (const k of Object.keys(live)) assert.equal(pick(got.records[k] as never, ['sector', 'rating', 'issuer']), pick(live[k]!, ['sector', 'rating', 'issuer']), k);
  });

  test('a scheme replaces the embedded record of the same normalised name, at its key; one of no name is added; an ambiguous name is not used', () => {
    const src = sources();
    const before = JSON.stringify(src);
    const m = withClientUploads(src, null, { records: got.records, report: got.report });
    assert.equal(JSON.stringify(src), before, 'the input is untouched');
    assert.deepEqual(m.debtReplaced, [{ scheme: 'DELTA Corporate Bond Fund-Reg(G)', key: D }]);
    assert.deepEqual(m.debtAdded, ['Vela New Debt Fund']);
    assert.deepEqual(m.notAdded, [{ scheme: 'Vela Dual Fund-Reg(G)', from: 'bonds', reason: DEBT_AMBIGUOUS_TEXT }]);
    assert.deepEqual(m.bondsAdded, [], 'the vendor layout never feeds the bonds held directly');
    assert.equal(m.sources.BONDS_UPLOAD, undefined);
    const rec = m.sources.DEBT_ANALYTICS![D] as Record<string, unknown>;
    assert.deepEqual([rec.uploadedFile, rec.uploaded], [true, undefined]);
    assert.deepEqual({ ...(rec.rating as object) }, { SOV: 50, AAA: 50 });
    assert.deepEqual(Object.keys(m.sources.DEBT_ANALYTICS!), [...Object.keys(DEBT), 'Vela New Debt Fund']);
  });

  test('the fund holding reads the replaced record through the same match, marked as an upload with no date', () => {
    const m = withClientUploads(sources(), null, { records: got.records, report: got.report });
    const h = debtHolding(D);
    const before = lookthroughOf(h, buildLookthroughContext(sources(), match));
    const after = lookthroughOf(h, buildLookthroughContext(m.sources, match));
    assert.deepEqual([before.provider, before.sourceKey], ['debt-vendor', D]);
    assert.deepEqual([after.provider, after.sourceKey], ['bonds-upload', D]);
    assert.deepEqual(after.debt!.ratings.map((r) => [r.label, r.pct]).sort(), [['AAA', 50], ['SOV', 50]]);
    assert.equal(after.asOn.kind, 'missing');
  });

  test('D226 F4: two rows of one fund with the same figures: the first serves, the other is said', () => {
    const rows = [ANALYTICS_HEADER, row({ scheme: D, company: 'TREPS', hold: 100, asset: 'Others' }), row({ scheme: 'delta corporate bond fund-reg(g)', company: 'TREPS', hold: 100, asset: 'Others' })];
    const g = loadBonds(bytesOf(rows), 'd.xlsx', X) as LoadedBonds;
    const m = withClientUploads(sources(), null, { records: g.records, report: g.report });
    assert.deepEqual(m.debtReplaced, [{ scheme: D, key: D }]);
    assert.deepEqual(m.notAdded.map((n) => n.reason), [DEBT_SAME_TEXT]);
    assert.deepEqual(m.debtChoices, [{ fund: D, rows: [D, 'delta corporate bond fund-reg(g)'], differ: false }]);
  });

  test('D226 F4: plan words are set aside: a Direct row serves the Regular and the Direct holding of an embedded Regular record', () => {
    const DD = 'Delta Corporate Bond Fund-Dir(G)';
    const g = loadBonds(bytesOf([ANALYTICS_HEADER, row({ scheme: DD, company: '7.18% GOI 2033', hold: 100, sector: 'Sovereign', asset: 'Debt', basket: 'SOV' })]), 'd.xlsx', X) as LoadedBonds;
    const m = withClientUploads(sources(), null, { records: g.records, report: g.report });
    assert.deepEqual([m.debtReplaced, m.debtAdded], [[{ scheme: DD, key: D }], []]);
    for (const name of [D, DD]) {
      const lt = lookthroughOf(debtHolding(name), buildLookthroughContext(m.sources, match));
      assert.deepEqual([lt.provider, lt.sourceKey, lt.debt!.ratings.map((r) => [r.label, r.pct])], ['bonds-upload', D, [['SOV', 100]]], name);
    }
  });

  test('D226 F4: an embedded Regular and Direct record, two file rows with other figures: each takes the row of its own plan', () => {
    const DD = 'Delta Corporate Bond Fund-Dir(G)';
    const src = { ...sources(), DEBT_ANALYTICS: { [D]: DEBT[D], [DD]: DEBT[D] } };
    const rows = [ANALYTICS_HEADER, row({ scheme: DD, company: '7.18% GOI 2033', hold: 100, sector: 'Sovereign', asset: 'Debt', basket: 'SOV' }), row({ scheme: D, company: 'Omega Paper', issuer: 'Omega Finance Ltd.', hold: 100, sector: 'Finance', asset: 'Debt', basket: 'AA' })];
    const g = loadBonds(bytesOf(rows), 'd.xlsx', X) as LoadedBonds;
    const m = withClientUploads(src, null, { records: g.records, report: g.report });
    assert.deepEqual(m.debtReplaced, [{ scheme: D, key: D }, { scheme: DD, key: DD }]);
    assert.deepEqual(m.debtChoices, [{ fund: DD, rows: [DD, D], differ: true }]);
    assert.deepEqual(m.notAdded, []);
    assert.equal(DEBT_SHADOWED_TEXT.includes('same plan first'), true);
  });

  test('D226 F3: a fund the embedded data knows as hybrid is not taken from the file; the hybrid holding keeps its route', () => {
    const HY = 'Vela Balanced Advantage Fund-Reg(G)';
    const rows = [ANALYTICS_HEADER, row({ scheme: HY, company: '8% Omega Finance 2030', issuer: 'Omega Finance Ltd.', hold: 40, sector: 'Finance', asset: 'Debt', basket: 'AAA' })];
    const g = loadBonds(bytesOf(rows), 'd.xlsx', X) as LoadedBonds;
    const viaHybrid = withClientUploads({ ...sources(), HYBRID_ANALYTICS: { [HY]: { eq: {}, db: {} } } }, null, { records: g.records, report: g.report });
    const viaMonitor = withClientUploads({ ...sources(), MF_PERF: { ...MF_PERF, [HY]: { type: 'hybrid' } } }, null, { records: g.records, report: g.report });
    for (const m of [viaHybrid, viaMonitor]) {
      assert.deepEqual(m.notAdded, [{ scheme: HY, from: 'bonds', reason: DEBT_HYBRID_TEXT }]);
      assert.deepEqual([m.debtAdded, m.debtReplaced], [[], []]);
      assert.equal(m.sources.DEBT_ANALYTICS, DEBT, 'nothing changed');
    }
  });
});
