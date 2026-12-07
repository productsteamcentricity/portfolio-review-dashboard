// covers: E-09 E-10 E-39 U-11 U-12 KI-367 Q-80 M2.3
// The client look-through uploads merged into the look-through sources (app/src/engine/lookthrough/client-uploads.ts) on
// synthetic statements (tests/fixtures/make-client-uploads.ts) and a synthetic embedded block. Answers worked out by hand:
//   - SOA scheme "Alpha" (PMS) holds 40 / 30 / 20 / cash 10: market cap Large 40 + 30 = 70, Small 20, Others (cash) 10;
//   - the embedded EQUITY_ANALYTICS has its own PMS record "Alpha" (Mid Cap 100): it stays in the block and the PMS holding
//     "Alpha" gets the uploaded record (provider soa-upload), never the embedded one;
//   - "Alpha" and "ALPHA" uploaded together are one name once normalised: neither is used, both are named, and the holding
//     gets what the provider gives without an upload (the embedded "Alpha"; without it, no record);
//   - a directly held bond never reaches DEBT_ANALYTICS (provider route 4: the classes of PRODUCT_CLASS_RULES have no data),
//     so the bonds upload is not added (needs a route change) and today's behaviour is pinned.
// No date arithmetic: the statements state no as-on date, which stays missing.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { HoldingLookthrough } from '../../../app/src/model/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { SOA_HEADER, alphaRows, bondsFile, soaFile, twoRows } from '../../fixtures/make-client-uploads.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { readSoaLookthrough, type SoaRecord } from '../../../app/src/ingest/soa-lookthrough.ts';
import { readBonds } from '../../../app/src/ingest/bonds.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block, type LookthroughSources } from '../../../app/src/engine/lookthrough/provider.ts';
import {
  BONDS_NOT_ROUTED_TEXT, NO_CLASS_TEXT, UPLOAD_DATE_MISSING_TEXT, UPLOAD_DATE_TYPED_METHOD, UPLOADED_TWICE_TEXT, unusedUploads, withClientUploads,
} from '../../../app/src/engine/lookthrough/client-uploads.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const EMBEDDED_ALPHA = { pcls: 'PMS', mcap: { 'Mid Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 100, 'Mid Cap']] };
const EQUITY: Block = {
  Alpha: EMBEDDED_ALPHA,
  'Kilo Flexi Cap Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 100, 'Large Cap']] },
};
const DEBT: Block = { 'Delta Corporate Bond Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AAA: 100 }, issuer: { 'Omega Finance Ltd.': 100 } } };
const MF_PERF: Block = { 'Kilo Flexi Cap Fund-Reg(G)': {}, 'Delta Corporate Bond Fund-Reg(G)': { debt: { YTM: 7, ModDur: 3 } } };
const STOCK_RET: Block = { 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' } };
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const sources = (equity: Block = EQUITY): LookthroughSources => ({
  EQUITY_ANALYTICS: equity, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: DEBT, STOCK_INFO: {}, STOCK_RET, MF_PERF, asOn: {},
});

let folio = 0;
function holdings(book: readonly BookRow[]) {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  return resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included');
}
const pms = (name: string, product = 'PMS'): BookRow => bookRow({ name, asset: 'Equity', product, mv: CR, folio: `U${++folio}` });
const ltOf = (src: LookthroughSources, row: BookRow): HoldingLookthrough => lookthroughOf(holdings([row])[0]!, buildLookthroughContext(src, match));
const soa = (rows: unknown[][]) => {
  const r = readSoaLookthrough(rows);
  assert.ok(r.ok);
  return r.ok ? { records: r.records, report: r.report } : (null as never);
};
const mix = (lt: HoldingLookthrough) => Object.fromEntries((lt.equity?.marketCap ?? []).map((r) => [r.label, Math.round(r.pct * 1e6) / 1e6]));

describe('withClientUploads: the uploaded statement beside the embedded records', () => {
  test('known answer: the PMS holding "Alpha" gets the uploaded Alpha (Large 70, Small 20, Others 10); the embedded "Alpha" stays', () => {
    const src = sources();
    const before = JSON.stringify(src);
    const m = withClientUploads(src, soa([SOA_HEADER, ...alphaRows('Alpha')]), null);
    assert.equal(JSON.stringify(src), before, 'the input is untouched');
    assert.notEqual(m.sources, src);
    assert.notEqual(m.sources.EQUITY_ANALYTICS, src.EQUITY_ANALYTICS);
    const block = m.sources.EQUITY_ANALYTICS!;
    assert.deepEqual(block['Alpha'], EMBEDDED_ALPHA, 'the embedded key is never replaced');
    assert.deepEqual(m.added.map((a) => [a.scheme, a.pcls]), [['Alpha', 'PMS']]);
    const key = m.added[0]!.key;
    assert.notEqual(key, 'Alpha');
    assert.equal((block[key] as SoaRecord).uploaded, true);
    const lt = ltOf(m.sources, pms('Alpha'));
    assert.deepEqual([lt.provider, lt.sourceKey], ['soa-upload', key]);
    assert.deepEqual(mix(lt), { 'Large Cap': 70, 'Small Cap': 20, Others: 10 });
    /* without the upload the same holding gets the embedded record */
    const own = ltOf(src, pms('Alpha'));
    assert.deepEqual([own.provider, own.sourceKey, mix(own)], ['equity-vendor', 'Alpha', { 'Mid Cap': 100 }]);
  });

  test('a scheme whose name no embedded key has keeps its own name as its key', () => {
    const m = withClientUploads(sources(), soa(soaFile()), null);
    assert.deepEqual(m.added.map((a) => [a.scheme, a.key, a.pcls]), [
      ['Alpha PMS Flexi', 'Alpha PMS Flexi', 'PMS'], ['Beta AIF Percent', 'Beta AIF Percent', 'AIF'], ['Gamma AIF Fraction', 'Gamma AIF Fraction', 'AIF'],
    ]);
    const aif = ltOf(m.sources, pms('Beta AIF Percent', 'AIF'));
    assert.deepEqual([aif.provider, aif.sourceKey], ['soa-upload', 'Beta AIF Percent']);
    assert.deepEqual(mix(aif), { 'Large Cap': 75, 'Mid Cap': 25 });
  });

  test('two uploaded schemes with one normalised name: neither is used, both named; the holding falls back to the provider without an upload', () => {
    const rows = [SOA_HEADER, ...alphaRows('Alpha'), ...alphaRows('ALPHA')];
    const m = withClientUploads(sources(), soa(rows), null);
    assert.deepEqual(m.added, []);
    assert.deepEqual(m.notAdded, [
      { scheme: 'Alpha', from: 'statement', reason: UPLOADED_TWICE_TEXT },
      { scheme: 'ALPHA', from: 'statement', reason: UPLOADED_TWICE_TEXT },
    ]);
    assert.deepEqual(Object.keys(m.sources.EQUITY_ANALYTICS!), Object.keys(EQUITY));
    /* with the embedded record: exactly what the provider gives without any upload */
    const got = ltOf(m.sources, pms('Alpha'));
    assert.deepEqual([got.provider, got.sourceKey], ['equity-vendor', 'Alpha']);
    assert.deepEqual(got, ltOf(sources(), pms('Alpha')));
    /* without one: no record, the provider's own exclusion */
    const { Alpha: _a, ...rest } = EQUITY;
    const none = ltOf(withClientUploads(sources(rest), soa(rows), null).sources, pms('Alpha'));
    assert.deepEqual([none.provider, none.exclusions.map((e) => [e.code, e.detail])], ['none', [['scheme-not-in-analytics', 'PMS']]]);
    assert.deepEqual(none, ltOf(sources(rest), pms('Alpha')));
  });

  test('a record without a readable class (pcls PMS or AIF) is not added', () => {
    const good = soa([SOA_HEADER, ...alphaRows('Alpha PMS Flexi')]);
    const records = { ...good.records, 'No Class Scheme': { ...good.records['Alpha PMS Flexi']!, pcls: 'MF' as never }, 'Blank Class': { ...good.records['Alpha PMS Flexi']!, pcls: undefined as never } };
    const m = withClientUploads(sources(), { records, report: good.report }, null);
    assert.deepEqual(m.added.map((a) => a.scheme), ['Alpha PMS Flexi']);
    assert.deepEqual(m.notAdded, [
      { scheme: 'No Class Scheme', from: 'statement', reason: NO_CLASS_TEXT },
      { scheme: 'Blank Class', from: 'statement', reason: NO_CLASS_TEXT },
    ]);
  });

  test("the reader's list of schemes read as fractions is carried through untouched", () => {
    const r = soa([SOA_HEADER, ...twoRows('Gamma AIF Fraction', 0.25, 0.75)]);
    assert.deepEqual(r.report.readAsFractions, ['Gamma AIF Fraction']);
    const m = withClientUploads(sources(), r, null);
    assert.deepEqual(m.readAsFractions, ['Gamma AIF Fraction']);
    assert.deepEqual(withClientUploads(sources(), null, null).readAsFractions, []);
  });

  test('the statement states no date: the as-on date is missing, never lent from the embedded data', () => {
    const src = { ...sources(), asOn: { EQUITY_ANALYTICS: { kind: 'value' as const, v: 20392, unit: 'date' as const, prov: { sources: [], method: 'test' } } } };
    const m = withClientUploads(src, soa([SOA_HEADER, ...alphaRows('Alpha')]), null);
    assert.deepEqual(m.asOn, { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: UPLOAD_DATE_MISSING_TEXT });
    assert.deepEqual(m.sources.asOn, src.asOn);
    const lt = ltOf(m.sources, pms('Alpha'));
    assert.equal(lt.asOn.kind, 'missing');
  });

  test('W-81: the day the analyst typed (15 Nov 2026 = day 20772) goes on each added record and is the holding\'s date; not lent to the embedded data', () => {
    const src = { ...sources(), asOn: { EQUITY_ANALYTICS: { kind: 'value' as const, v: 20392, unit: 'date' as const, prov: { sources: [], method: 'test' } } } };
    const m = withClientUploads(src, soa([SOA_HEADER, ...alphaRows('Alpha')]), null, 20772);
    assert.deepEqual(m.asOn, { kind: 'value', v: 20772, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_TYPED_METHOD } });
    const key = m.added[0]!.key;
    assert.equal((m.sources.EQUITY_ANALYTICS![key] as { asOnDay?: number }).asOnDay, 20772);
    assert.deepEqual(m.sources.EQUITY_ANALYTICS!['Alpha'], EMBEDDED_ALPHA, 'the embedded record carries no typed day');
    assert.deepEqual(m.sources.asOn, src.asOn);
    const lt = ltOf(m.sources, pms('Alpha'));
    assert.deepEqual([lt.provider, lt.asOn.kind, lt.asOn.kind === 'value' ? lt.asOn.v : null], ['soa-upload', 'value', 20772]);
    // null, or a value that is not an integer day: exactly the undated merge
    const undated = withClientUploads(src, soa([SOA_HEADER, ...alphaRows('Alpha')]), null);
    for (const d of [null, 20772.5, Number.NaN]) assert.deepEqual(withClientUploads(src, soa([SOA_HEADER, ...alphaRows('Alpha')]), null, d), undated, String(d));
  });

  test('every uploaded scheme no holding of the review used is listed', () => {
    const m = withClientUploads(sources(), soa(soaFile()), null);
    const ctx = buildLookthroughContext(m.sources, match);
    const hs = holdings([pms('Alpha PMS Flexi'), bookRow({ name: 'Kilo Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: CR, folio: 'K1' })]);
    const lts = hs.map((h) => lookthroughOf(h, ctx));
    assert.deepEqual(lts.map((x) => x.provider), ['soa-upload', 'equity-vendor']);
    assert.deepEqual(unusedUploads(m, lts), ['Beta AIF Percent', 'Gamma AIF Fraction']);
    assert.deepEqual(unusedUploads(m, []), ['Alpha PMS Flexi', 'Beta AIF Percent', 'Gamma AIF Fraction']);
  });

  test('a mutual fund holding is never served an uploaded record (rule 4)', () => {
    const m = withClientUploads(sources(), soa([SOA_HEADER, ...alphaRows('Kilo Flexi Cap Fund-Reg(G)')]), null);
    const lt = ltOf(m.sources, bookRow({ name: 'Kilo Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: CR, folio: 'K2' }));
    assert.deepEqual([lt.provider, lt.sourceKey], ['equity-vendor', 'Kilo Flexi Cap Fund-Reg(G)']);
  });
});

describe('the bonds upload: not added, a directly held bond never reaches DEBT_ANALYTICS (needs a route change)', () => {
  test('every bonds record is named with the reason and the debt block is unchanged', () => {
    const b = readBonds(bondsFile());
    assert.ok(b.ok);
    if (!b.ok) return;
    const m = withClientUploads(sources(), null, { records: b.records, report: b.report });
    assert.equal(m.sources.DEBT_ANALYTICS, DEBT);
    assert.deepEqual(m.notAdded, Object.keys(b.records).map((scheme) => ({ scheme, from: 'bonds', reason: BONDS_NOT_ROUTED_TEXT })));
    assert.deepEqual(m.added, []);
  });

  test("today's behaviour, pinned: a direct bond is 'class-without-data' even beside an uploaded record of its own name", () => {
    const own = { 'HDFC Bank NCD 2030': { sector: {}, rating: { AAA: 100 }, issuer: { 'HDFC Bank Ltd.': 100 }, weight: 100, uploaded: true } };
    const src = { ...sources(), DEBT_ANALYTICS: { ...DEBT, ...own } };
    const lt = ltOf(src, bookRow({ name: 'HDFC Bank NCD 2030', asset: 'Debt', product: 'Bonds', mv: CR, folio: 'B1' }));
    assert.deepEqual([lt.provider, lt.debt, lt.exclusions.map((e) => [e.sleeve, e.code, e.detail])], ['none', null, [['debt', 'class-without-data', 'Rupee bonds and NCDs']]]);
  });
});
