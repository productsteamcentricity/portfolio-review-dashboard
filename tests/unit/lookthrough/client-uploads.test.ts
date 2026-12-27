// covers: E-09 E-10 E-39 U-11 U-12 KI-367 Q-80 M2.3
// The client look-through uploads merged into the look-through sources (app/src/engine/lookthrough/client-uploads.ts) on
// synthetic statements (tests/fixtures/make-client-uploads.ts) and a synthetic embedded block. Answers worked out by hand:
//   - SOA scheme "Alpha" (PMS) holds 40 / 30 / 20 / cash 10: market cap Large 40 + 30 = 70, Small 20, Others (cash) 10;
//   - the embedded EQUITY_ANALYTICS has its own PMS record "Alpha" (Mid Cap 100): it stays in the block and the PMS holding
//     "Alpha" gets the uploaded record (provider soa-upload), never the embedded one;
//   - "Alpha" and "ALPHA" uploaded together are one name once normalised: neither is used, both are named, and the holding
//     gets what the provider gives without an upload (the embedded "Alpha"; without it, no record);
//   - W-188 (D215): the bonds file's instruments go into their own block (BONDS_UPLOAD) and a directly held bond, NCD or
//     debenture of the same normalised name takes its debt look-through from it; the hand-worked book is below.
// No date arithmetic: the statements state no as-on date, which stays missing.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { HoldingLookthrough } from '../../../app/src/model/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { computeDebt } from '../../../app/src/engine/lookthrough/debt.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { BONDS_HEADER, SOA_HEADER, alphaRows, bondsFile, soaFile, twoRows } from '../../fixtures/make-client-uploads.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { readSoaLookthrough, type SoaRecord } from '../../../app/src/ingest/soa-lookthrough.ts';
import { readBonds } from '../../../app/src/ingest/bonds.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block, type LookthroughSources } from '../../../app/src/engine/lookthrough/provider.ts';
import {
  BONDS_TWICE_TEXT, NO_CLASS_TEXT, UPLOAD_DATE_MISSING_TEXT, UPLOAD_DATE_TYPED_METHOD, UPLOAD_DATE_VALUATION_METHOD, UPLOADED_TWICE_TEXT, unusedUploads, withClientUploads,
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

describe('W-188 (D215): the bonds file feeds the debt look-through of a bond held directly', () => {
  const BOND_ROWS = [BONDS_HEADER,
    ['Golf Finance NCD 2030', 100, 'AAA', 'Golf Finance Ltd'], // one row
    ['Hotel Bank Bond 2031', 60, 'AAA', 'Hotel Bank Ltd'], ['Hotel Bank Bond 2031', 40, 'AA+', 'Hotel Bank Ltd'], // split 60/40
    ['India Corp NCD 2029', null, 'AA', 'Golf Finance Ltd'], // blank % on a single row = 100; the issuer of Golf again
    ['Kilo Corp NCD 2032', 60, 'AAA', 'Kilo Corp Ltd'], ['Kilo Corp NCD 2032', 30, 'AA', 'Kilo Corp Ltd'], // rows add to 90
    ['Not Held NCD 2035', 100, 'AAA', 'November Ltd'], // in the file, not held
    ['Delta Corporate Bond Fund-Reg(G)', 100, 'D', 'Bad Issuer Ltd'], // a mutual fund's name: never offered to the fund
  ];
  const bondsUp = (rows: unknown[][] = BOND_ROWS) => {
    const r = readBonds(rows);
    assert.ok(r.ok);
    return r.ok ? { records: r.records, report: r.report } : (null as never);
  };
  const bond = (name: string, cr: number, product = 'NCD'): BookRow => bookRow({ name, asset: 'Debt', product, mv: cr * CR, folio: `B${++folio}` });
  const BOOK = [bond('Golf Finance NCD 2030', 2), bond('Hotel Bank Bond 2031', 1, 'Bonds'), bond('India Corp NCD 2029', 1, 'Debentures'),
    bond('Kilo Corp NCD 2032', 1), bond('Lima NCD 2033', 1), bookRow({ name: 'Delta Corporate Bond Fund-Reg(G)', asset: 'Debt', mv: CR, folio: `B${++folio}` })];
  const r6 = (x: number): number => Math.round(x * 1e6) / 1e6;
  const rowsOf = (w: ReadonlyArray<{ label: string; pct: number }>) => Object.fromEntries(w.map((x) => [x.label, r6(x.pct)]));

  test('the merge: each instrument in BONDS_UPLOAD, marked uploaded; DEBT_ANALYTICS untouched; the input untouched', () => {
    const src = sources();
    const before = JSON.stringify(src);
    const m = withClientUploads(src, null, bondsUp());
    assert.equal(JSON.stringify(src), before);
    assert.equal(m.sources.DEBT_ANALYTICS, DEBT);
    assert.deepEqual(m.bondsAdded, ['Golf Finance NCD 2030', 'Hotel Bank Bond 2031', 'India Corp NCD 2029', 'Kilo Corp NCD 2032', 'Not Held NCD 2035', 'Delta Corporate Bond Fund-Reg(G)']);
    assert.deepEqual(m.notAdded, []);
    assert.equal((m.sources.BONDS_UPLOAD!['Golf Finance NCD 2030'] as { uploaded?: unknown }).uploaded, true);
    assert.equal('BONDS_UPLOAD' in withClientUploads(src, null, null).sources, false, 'no file: no block');
  });

  test('hand-worked holdings: one row, 60/40, blank = 100, rows of 90; the whole value in debt, provider bonds-upload', () => {
    const m = withClientUploads(sources(), null, bondsUp());
    const hs = holdings(BOOK);
    const ctx = buildLookthroughContext(m.sources, match);
    const lt = new Map(hs.map((h) => [h.instrumentName, lookthroughOf(h, ctx)] as const));
    const golf = lt.get('Golf Finance NCD 2030')!;
    assert.deepEqual([golf.provider, golf.sourceKey, golf.expected, golf.exclusions, golf.equity], ['bonds-upload', 'Golf Finance NCD 2030', ['debt'], [], null]);
    assert.deepEqual([golf.debt!.weightPct, rowsOf(golf.debt!.ratings), rowsOf(golf.debt!.issuers)], [100, { AAA: 100 }, { 'Golf Finance Ltd': 100 }]);
    assert.deepEqual(rowsOf(lt.get('Hotel Bank Bond 2031')!.debt!.ratings), { AAA: 60, 'AA+': 40 });
    assert.deepEqual(rowsOf(lt.get('India Corp NCD 2029')!.debt!.ratings), { AA: 100 });
    // 60 and 30 of a total of 90: 66.666667 and 33.333333
    assert.deepEqual(rowsOf(lt.get('Kilo Corp NCD 2032')!.debt!.ratings), { AAA: 66.6667, AA: 33.3333 });
    // a held bond not in the file: exactly as without the file
    const lima = lt.get('Lima NCD 2033')!;
    assert.deepEqual([lima.provider, lima.debt, lima.exclusions.map((e) => [e.sleeve, e.code, e.detail])], ['none', null, [['debt', 'class-without-data', 'Rupee bonds and NCDs']]]);
    // the mutual fund of the same name as a file instrument keeps its embedded record (same product class only)
    const delta = lt.get('Delta Corporate Bond Fund-Reg(G)')!;
    assert.deepEqual([delta.provider, rowsOf(delta.debt!.ratings)], ['debt-vendor', { AAA: 100 }]);
  });

  test('the debt block: exposure 6 Cr; two bonds of one issuer add (Golf Finance 3 of the 7 Cr the issuers are of); ratings and buckets', () => {
    const m = withClientUploads(sources(), null, bondsUp());
    const hs = holdings(BOOK);
    const ctx = buildLookthroughContext(m.sources, match);
    const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const)));
    const d = computeDebt(items, committedRatingMap(), MF_PERF);
    assert.equal(d.exposure.kind === 'value' ? r6(d.exposure.v) : null, 6);
    const iss = Object.fromEntries(d.issuers.lines.filter((l) => l.kind === 'component').map((l) => [l.label, l.pct.kind === 'value' ? r6(l.pct.v) : null]));
    // CR-0040 (item 4): Lima, a bond held directly that the file does not name, enters by its name; the issuer base is 6 + 1 = 7 Cr
    // Golf 2 + India Corp 1 = 3 of 7; Hotel 1, Kilo 1, Lima 1, Omega (Delta) 1: each 14.285714
    assert.deepEqual(iss, { 'Golf Finance Ltd': 42.857143, 'Hotel Bank Ltd': 14.285714, 'Kilo Corp Ltd': 14.285714, Lima: 14.285714, 'Omega Finance Ltd.': 14.285714 });
    const groups = Object.fromEntries(d.ratingGroups.lines.map((l) => [l.label, l.pct.kind === 'value' ? r6(l.pct.v) : null]));
    // Kilo's shares as the reader rounds them (4 places, as the live page): 66.6667 and 33.3333 of 1 Cr.
    // AAA: Golf 2 + Hotel 0.6 + Kilo 0.666667 + Delta 1 = 4.266667 of 6 = 71.111117; AA+: Hotel 0.4 = 6.666667;
    // AA and below: India 1 + Kilo 0.333333 = 1.333333 of 6 = 22.222217
    assert.deepEqual(groups, { 'AAA/A1+': 71.111117, 'AA+': 6.666667, 'AA & Below': 22.222217 });
    // yield and duration: the file has none; only the mutual fund counts (as without the file)
    assert.deepEqual(d.ytm, computeDebt(itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, buildLookthroughContext(sources(), match))] as const))), committedRatingMap(), MF_PERF).ytm);
  });

  test('one normalised name twice in the file: neither is used, both named; the held bond is as without the file', () => {
    const m = withClientUploads(sources(), null, bondsUp([BONDS_HEADER, ['Mike NCD 2030', 100, 'AAA', 'Mike Ltd'], ['MIKE  NCD 2030', 100, 'AA', 'Mike Ltd']]));
    assert.deepEqual(m.notAdded, [{ scheme: 'Mike NCD 2030', from: 'bonds', reason: BONDS_TWICE_TEXT }, { scheme: 'MIKE  NCD 2030', from: 'bonds', reason: BONDS_TWICE_TEXT }]);
    assert.deepEqual(m.bondsAdded, []);
    const lt = ltOf(m.sources, bond('Mike NCD 2030', 1));
    assert.deepEqual([lt.provider, lt.exclusions.map((e) => e.code)], ['none', ['class-without-data']]);
  });

  test('a near name is never a match; a US-dollar bond takes its record; a sovereign gold bond stays a commodity', () => {
    const m = withClientUploads(sources(), null, bondsUp([BONDS_HEADER, ['Golf Finance NCD 2030 Series A', 100, 'AAA', 'Golf Finance Ltd'],
      ['Oscar Corp USD Bond 2030', 100, 'AA', 'Oscar Corp'], ['Sovereign Gold Bond 2031', 100, 'SOV', 'Government of India']]));
    assert.equal(ltOf(m.sources, bond('Golf Finance NCD 2030', 1)).provider, 'none');
    const usd = ltOf(m.sources, bond('Oscar Corp USD Bond 2030', 1, 'USD Bond'));
    assert.deepEqual([usd.provider, rowsOf(usd.debt!.ratings)], ['bonds-upload', { AA: 100 }]);
    const sgb = ltOf(m.sources, bond('Sovereign Gold Bond 2031', 1, 'Bonds'));
    assert.deepEqual([sgb.provider, sgb.exclusions.map((e) => e.code)], ['none', ['commodity']]);
  });

  test('another coupon, year or product is another instrument (review V-187, findings 1 and 5)', () => {
    const m = withClientUploads(sources(), null, bondsUp([BONDS_HEADER, ['8% Zeta Finance NCD 2028', 100, 'BBB', 'Zeta Finance Ltd'], ['8.8% Yota Finance NCD 2028', 100, 'AA', 'Yota Ltd'], ['8% Yota Finance NCD 2028', 100, 'A', 'Yota Ltd'],
      ['Zeta Finance Deposit 2029', 100, 'AAA', 'Zeta Finance Ltd']]));
    const of = (name: string, product = 'NCD') => { const lt = ltOf(m.sources, bond(name, 1, product)); return [lt.provider, lt.debt ? Object.keys(rowsOf(lt.debt.ratings))[0] : null]; };
    assert.deepEqual(of('8.8% Zeta Finance NCD 2028'), ['none', null], 'the 8.8% bond is not the 8% bond');
    assert.deepEqual(of('8.00% Zeta Finance NCD 2028'), ['bonds-upload', 'BBB'], '8.00 is 8');
    assert.deepEqual(of('8.80% YOTA FINANCE NCD 2028'), ['bonds-upload', 'AA'], 'two coupons of one issuer and year, each its own');
    assert.deepEqual(of('8% Yota Finance NCD 2028'), ['bonds-upload', 'A']);
    assert.deepEqual(m.notAdded, []);
    assert.equal(of('Zeta Finance Deposit 2029', 'Fixed Deposit')[0], 'none', 'only a bond class reads the file');
  });

  test('the date: the bonds file takes the date given for it (never the typed statement date), with its source', () => {
    const day = 20725;
    const m = withClientUploads(sources(), soa([SOA_HEADER, ...alphaRows('Alpha')]), bondsUp(), { day: 20700, from: 'typed' }, { day, from: 'valuation' });
    const lt = ltOf(m.sources, bond('Golf Finance NCD 2030', 1));
    assert.equal(lt.asOn.kind === 'value' ? lt.asOn.v : null, day);
    assert.equal(lt.asOn.kind === 'value' ? lt.asOn.prov.method : null, UPLOAD_DATE_VALUATION_METHOD);
    const none = ltOf(withClientUploads(sources(), null, bondsUp()).sources, bond('Golf Finance NCD 2030', 1));
    assert.equal(none.asOn.kind, 'missing');
  });

  test('order does not matter: the statement and the bonds file give the same records whichever is passed alone or with the other', () => {
    const both = withClientUploads(sources(), soa([SOA_HEADER, ...alphaRows('Alpha')]), bondsUp());
    const bondsOnly = withClientUploads(sources(), null, bondsUp());
    assert.deepEqual(both.sources.BONDS_UPLOAD, bondsOnly.sources.BONDS_UPLOAD);
    assert.deepEqual(both.added, withClientUploads(sources(), soa([SOA_HEADER, ...alphaRows('Alpha')]), null).added);
  });
});
