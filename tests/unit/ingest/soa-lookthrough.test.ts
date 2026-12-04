// covers: E-09 U-11 KI-077 NEW-31 OD-11 M2.3
// The client PMS/AIF statement reader (app/src/ingest/soa-lookthrough.ts) on synthetic statements
// (tests/fixtures/make-client-uploads.ts). Answers worked out by hand: Alpha holds 40 / 30 / 20 / cash 10 (total 100), so
// the market-cap shares are Large 70, Small 20, Others 10, and the sector shares are of the 90 without cash:
// Bank 40/90 = 44.4444, IT 30/90 = 33.3333, Capital Goods 20/90 = 22.2222.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSoaLookthrough, readSoaLookthrough, soaClassOf } from '../../../app/src/ingest/soa-lookthrough.ts';
import { isClientUploadError, type ClientSheetJS } from '../../../app/src/ingest/client-workbook.ts';
import { SOA_HEADER, alphaRows, soaFile, soaRow, twoRows } from '../../fixtures/make-client-uploads.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const X = loadSheetJS() as unknown as ClientSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function bytes(sheets: Array<[string, unknown[][]]>): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of sheets) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));
const read = (rows: unknown[][]) => { const r = readSoaLookthrough(rows); assert.ok(r.ok); return r.ok ? r : (null as never); };

describe('client statement reader', () => {
  test('one scheme: shares, stocks, weight, class and the upload mark; cash in Others and out of sectors and stocks', () => {
    const r = read([SOA_HEADER, ...alphaRows()]);
    assert.deepEqual(plain(r.records['Alpha PMS Flexi']), {
      mcap: { 'Large Cap': 70, 'Small Cap': 20, Others: 10 },
      sector: { Bank: 44.4444, IT: 33.3333, 'Capital Goods': 22.2222 },
      stocks: [['HDFC Bank Ltd.', 40, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap'], ['Small Co Ltd.', 20, 'Small Cap']],
      weight: 100, uploaded: true, pcls: 'PMS',
    });
    assert.equal(r.report.schemesRead, 1);
    assert.equal(r.report.rowsRead, 4);
  });

  test('a 0.25 fraction row and a 25 percent row give the same weight and shares (per scheme)', () => {
    const r = read(soaFile());
    const p = r.records['Beta AIF Percent']!, f = r.records['Gamma AIF Fraction']!;
    assert.deepEqual(plain(f), plain(p));
    assert.equal(p.weight, 100);
    assert.deepEqual(plain(p.stocks), [['Beta Corp Ltd.', 75, 'Large Cap'], ['Alpha Corp Ltd.', 25, 'Mid Cap']]);
    assert.equal(r.report.scale['Beta AIF Percent'], 'percent');
    assert.equal(r.report.scale['Gamma AIF Fraction'], 'fraction');
  });

  test('the scale rule is per scheme: many small percent holdings stay percent, fractions in one scheme do not change another', () => {
    const many: unknown[][] = [];
    for (let i = 0; i < 60; i++) many.push(soaRow({ scheme: 'Many Small PMS', company: 'Co ' + i, hold: 1.0, mcap: 'Large Cap' }));
    const r = read([SOA_HEADER, ...many, ...twoRows('Frac AIF', 0.4, 0.6)]);
    assert.equal(r.records['Many Small PMS']!.weight, 60);
    assert.equal(r.report.scale['Many Small PMS'], 'percent');
    assert.equal(r.records['Frac AIF']!.weight, 100);
  });

  test('the class is the base file substring rule: "PMS - Discretionary" and lower-case "pms" are PMS, "AIF Cat III" is AIF', () => {
    assert.equal(soaClassOf('PMS - Discretionary'), 'PMS');
    assert.equal(soaClassOf('pms'), 'PMS');
    assert.equal(soaClassOf(' AIF Cat III '), 'AIF');
    assert.equal(soaClassOf('Mutual Fund'), null);
    assert.equal(soaClassOf(''), null);
    const r = read([SOA_HEADER, ...alphaRows('Disc PMS', 'PMS - Discretionary'), ...alphaRows('Low PMS', 'pms'), ...twoRows('Cat3 AIF', 25, 75, 'AIF Category III')]);
    assert.deepEqual(['Disc PMS', 'Low PMS', 'Cat3 AIF'].map((k) => r.records[k]!.pcls), ['PMS', 'PMS', 'AIF']);
  });

  test('a scheme whose class cannot be read is named with its reason and is not returned (never merged, never MF)', () => {
    const r = read([SOA_HEADER, ...alphaRows(), ...alphaRows('Blank Cat', ''), ...twoRows('Fund Cat', 25, 75, 'Mutual Fund'),
      soaRow({ cat: 'PMS', scheme: 'Mixed Cat', company: 'A Ltd.', hold: 50 }), soaRow({ cat: 'AIF', scheme: 'Mixed Cat', company: 'B Ltd.', hold: 50 })]);
    assert.deepEqual(Object.keys(r.records), ['Alpha PMS Flexi']);
    assert.deepEqual(r.report.unreadable.map((u) => u.scheme), ['Blank Cat', 'Fund Cat', 'Mixed Cat']);
    assert.match(r.report.unreadable[0]!.reason, /blank on every row/);
    assert.match(r.report.unreadable[1]!.reason, /neither PMS nor AIF/);
    assert.match(r.report.unreadable[2]!.reason, /more than one/);
  });

  test('rows skipped by reason; a stock name falls back from Corrected Name to Company Name', () => {
    const rows = [SOA_HEADER, ...alphaRows(),
      soaRow({ scheme: 'Alpha PMS Flexi', company: '', hold: 5 }), soaRow({ scheme: 'Alpha PMS Flexi', company: 'X Ltd.', hold: 'n/a' }),
      soaRow({ scheme: 'Alpha PMS Flexi', company: 'Y Ltd.', hold: 0 }), soaRow({ scheme: 'Alpha PMS Flexi', company: 'Z Ltd.', hold: -3 }),
      soaRow({ scheme: '', company: 'W Ltd.', hold: 4 }), ['', '', '', '', '', '', '', '']];
    const r = read(rows);
    assert.deepEqual(r.report.rowsSkipped, { 'no-scheme-name': 1, 'no-stock-name': 1, 'holding-missing-or-not-a-number': 1, 'holding-zero-or-negative': 2 });
    assert.equal(r.records['Alpha PMS Flexi']!.weight, 100);
    assert.equal(r.records['Alpha PMS Flexi']!.stocks[0]![0], 'HDFC Bank Ltd.');
  });

  test('headings by name, not position: shuffled columns read the same; a missing heading refuses with its name', () => {
    const order = [4, 0, 7, 2, 1, 6, 3, 5];
    const shuffled = [SOA_HEADER, ...alphaRows()].map((r) => order.map((j) => r[j]));
    assert.deepEqual(plain(read(shuffled).records), plain(read([SOA_HEADER, ...alphaRows()]).records));
    const noSector = [SOA_HEADER, ...alphaRows()].map((r) => r.filter((_, j) => j !== 5));
    const bad = readSoaLookthrough(noSector);
    assert.ok(!bad.ok);
    if (!bad.ok) assert.match(bad.reason, /heading missing: Sector/);
  });

  test('names are never merged: spellings that differ in case or spacing stay two records and are listed as near-names', () => {
    const r = read([SOA_HEADER, ...alphaRows('Alpha PMS Flexi'), ...alphaRows('ALPHA PMS  Flexi')]);
    assert.equal(Object.keys(r.records).length, 2);
    assert.deepEqual(r.report.nearNames, [['Alpha PMS Flexi', 'ALPHA PMS  Flexi']].map((g) => g));
  });

  test('a scheme named like an object property cannot pollute the result', () => {
    const r = read([SOA_HEADER, ...alphaRows('__proto__'), ...alphaRows('constructor')]);
    assert.deepEqual(Object.keys(r.records).sort(), ['__proto__', 'constructor']);
    assert.equal(({} as Record<string, unknown>)['weight'], undefined);
  });

  test('the workbook path: limits, a PMS/AIF performance file is refused naming the other input, nothing is kept', () => {
    const ok = loadSoaLookthrough(bytes([['Statement', soaFile()]]), 'statement.xlsx', X);
    assert.ok(!isClientUploadError(ok));
    if (!isClientUploadError(ok)) { assert.equal(ok.report.schemesRead, 3); assert.match(ok.sha256, /^[0-9a-f]{64}$/); assert.equal(ok.sheet, 'Statement'); }
    const perf = loadSoaLookthrough(bytes([['PMS', [['Scheme Name', '1Y', '3Y'], ['Some PMS', 10, 12]]], ['AIF', [['Scheme Name', '1Y'], ['Some AIF', 9]]]]), 'perf.xlsx', X);
    assert.ok(isClientUploadError(perf));
    if (isClientUploadError(perf)) { assert.equal(perf.reason, 'wrong-layout'); assert.match(perf.message, /PMS\/AIF performance input/); assert.doesNotMatch(perf.message, /perf\.xlsx/); }
    const junk = loadSoaLookthrough(new Uint8Array([1, 2, 3, 4]), 'client name.xlsx', X);
    assert.ok(isClientUploadError(junk));
    if (isClientUploadError(junk)) { assert.doesNotMatch(junk.message, /client name/); }
    const big = loadSoaLookthrough(new Uint8Array(41 * 1024 * 1024), 'x.xlsx', X);
    assert.ok(isClientUploadError(big) && big.reason === 'too-large');
    const none = loadSoaLookthrough(bytes([['S', [SOA_HEADER, ...twoRows('Only MF', 25, 75, 'Mutual Fund')]]]), 'x.xlsx', X);
    assert.ok(isClientUploadError(none));
    if (isClientUploadError(none)) { assert.equal(none.reason, 'no-records'); assert.match(none.detail?.[0] ?? '', /^Only MF: /); }
    const wrong = loadSoaLookthrough(bytes([['S', [['Foo', 'Bar'], [1, 2]]]]), 'x.xlsx', X);
    assert.ok(isClientUploadError(wrong) && wrong.reason === 'not-this-layout');
  });
});
