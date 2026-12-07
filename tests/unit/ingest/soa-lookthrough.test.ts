// covers: E-09 U-11 KI-077 NEW-31 OD-11 M2.3
// The client PMS/AIF statement reader (app/src/ingest/soa-lookthrough.ts) on synthetic statements
// (tests/fixtures/make-client-uploads.ts). Answers worked out by hand: Alpha holds 40 / 30 / 20 / cash 10 (total 100), so
// the market-cap shares are Large 70, Small 20, Others 10, and the sector shares are of the 90 without cash:
// Bank 40/90 = 44.4444, IT 30/90 = 33.3333, Capital Goods 20/90 = 22.2222.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSoaLookthrough, readSoaLookthrough, soaClassOf, cutName, SOA_TOTAL_CAP_PCT } from '../../../app/src/ingest/soa-lookthrough.ts';
import { isClientUploadError, type ClientSheetJS } from '../../../app/src/ingest/client-workbook.ts';
import { SOA_HEADER, alphaRows, holdingCells, soaFile, soaRow, twoRows } from '../../fixtures/make-client-uploads.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const X = loadSheetJS() as unknown as ClientSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function bytes(sheets: Array<[string, unknown[][]]>, percent: Set<string> = new Set(), origin = 'A1'): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of sheets) {
    const ws = X.utils['aoa_to_sheet']!(rows, { origin }) as Record<string, { z?: string }>;
    for (const k of percent) { const [r, c] = k.split(',').map(Number); const a = X.utils['encode_cell']!({ r: r! + (origin === 'A1' ? 0 : 2), c: c! + (origin === 'A1' ? 0 : 1) }) as string; if (ws[a]) ws[a]!.z = '0%'; }
    X.utils['book_append_sheet']!(wb, ws, n);
  }
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));
const read = (rows: unknown[][], pc?: Set<string>) => { const r = readSoaLookthrough(rows, pc); assert.ok(r.ok); return r.ok ? r : (null as never); };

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

  test('a percent-formatted 0.25 row and a plain 25 row give the same weight and shares (per scheme)', () => {
    const rows = soaFile();
    const r = read(rows, holdingCells(rows, 'Gamma AIF Fraction'));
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
    const rows = [SOA_HEADER, ...many, ...twoRows('Frac AIF', 0.4, 0.6)];
    const r = read(rows, holdingCells(rows, 'Frac AIF'));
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
    const ok = loadSoaLookthrough(bytes([['Statement', soaFile()]], holdingCells(soaFile(), 'Gamma AIF Fraction')), 'statement.xlsx', X);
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

describe('client statement reader: percent or fraction is never guessed (B1)', () => {
  const one = (scheme: string, holds: number[], pc = false): { rows: unknown[][]; cells: Set<string> } => {
    const rows = [SOA_HEADER, ...holds.map((h, i) => soaRow({ scheme, company: 'Co ' + i, hold: h, mcap: 'Large Cap' }))];
    return { rows, cells: pc ? holdingCells(rows, scheme) : new Set() };
  };
  const stocks = (r: ReturnType<typeof read>, k: string): number[] => r.records[k]!.stocks.map((x) => x[1]).sort((a, b) => a - b);
  const refused = (r: ReturnType<typeof read>, k: string): void => {
    assert.equal(r.records[k], undefined);
    const u = r.report.unreadable.find((x) => x.scheme === k);
    assert.ok(u, k + ' is reported');
    assert.equal(u!.reason, 'cannot tell whether the weights are fractions or percent: format the column as a percentage or type percent figures');
  };

  test('percent-formatted 0.25 / 0.75 is a fraction: 25 / 75', () => {
    const { rows, cells } = one('S', [0.25, 0.75], true);
    const r = read(rows, cells);
    assert.deepEqual(stocks(r, 'S'), [25, 75]);
    assert.equal(r.records['S']!.weight, 100);
    assert.equal(r.report.scale['S'], 'fraction');
  });
  test('plain 25 / 75 is percent as typed: 25 / 75', () => {
    const r = read(one('S', [25, 75]).rows);
    assert.deepEqual(stocks(r, 'S'), [25, 75]);
    assert.equal(r.report.scale['S'], 'percent');
  });
  test('plain 0.8 + 0.8 (adds to 1.6, above the whole) is percent as typed: 0.8 each, weight 1.6', () => {
    const r = read(one('S', [0.8, 0.8]).rows);
    assert.deepEqual(stocks(r, 'S'), [0.8, 0.8]);
    assert.equal(r.records['S']!.weight, 1.6);
  });
  test('plain 0.4 / 0.5 / 0.3 (adds to 1.2) is percent as typed, weight 1.2', () => {
    const r = read(one('S', [0.4, 0.5, 0.3]).rows);
    assert.deepEqual(stocks(r, 'S'), [0.3, 0.4, 0.5]);
    assert.equal(r.records['S']!.weight, 1.2);
  });
  test('plain 0.5 and 50 (one value above 1): both as typed, 0.5 and 50', () => {
    const r = read(one('S', [0.5, 50]).rows);
    assert.deepEqual(stocks(r, 'S'), [0.5, 50]);
    assert.equal(r.report.scale['S'], 'percent');
  });
  test('plain 0.25 / 0.75 (adds to exactly 1) is read as fractions: 25 / 75, weight 100, listed in readAsFractions', () => {
    const r = read(one('S', [0.25, 0.75]).rows);
    assert.deepEqual(stocks(r, 'S'), [25, 75]);
    assert.equal(r.records['S']!.weight, 100);
    assert.equal(r.report.scale['S'], 'fraction');
    assert.deepEqual(r.report.readAsFractions, ['S']);
    assert.deepEqual(r.report.unreadable, []);
  });
  test('plain 0.3 / 0.3 (adds to 0.6, not about 100 %) is refused and named; never a weight', () => {
    const r = read(one('S', [0.3, 0.3]).rows);
    refused(r, 'S');
    assert.equal(r.report.scale['S'], undefined);
    assert.equal(r.report.schemesRead, 0);
    assert.deepEqual(r.report.readAsFractions, []);
  });
  test('plain 0.4 / 0.4 (adds to 0.8) is still refused', () => {
    refused(read(one('S', [0.4, 0.4]).rows), 'S');
  });
  test('a single plain 1 is read as 100 and listed; a single plain 100 is 100 and not listed', () => {
    const r = read(one('S', [1]).rows);
    assert.deepEqual(stocks(r, 'S'), [100]);
    assert.deepEqual(r.report.readAsFractions, ['S']);
    const q = read(one('T', [100]).rows);
    assert.deepEqual(stocks(q, 'T'), [100]);
    assert.deepEqual(q.report.readAsFractions, []);
  });
  test('the tolerance is half a point, edges included: 0.5 + 0.495 (0.995) and 0.5 + 0.505 (1.005) are fractions; 0.5 + 0.49 (0.99) is refused; 0.5 + 0.51 (1.01) is percent as typed', () => {
    const lo = read(one('S', [0.5, 0.495]).rows);
    assert.deepEqual(stocks(lo, 'S'), [49.5, 50]);
    assert.equal(lo.records['S']!.weight, 99.5);
    assert.deepEqual(lo.report.readAsFractions, ['S']);
    assert.deepEqual(stocks(read(one('S', [0.5, 0.505]).rows), 'S'), [50, 50.5]);
    refused(read(one('S', [0.5, 0.49]).rows), 'S');
    const hi = read(one('S', [0.5, 0.51]).rows);
    assert.deepEqual(stocks(hi, 'S'), [0.5, 0.51]);
    assert.deepEqual(hi.report.readAsFractions, []);
  });
  test('percent-formatted 0.25 / 0.75 is a fraction by its format and is NOT listed in readAsFractions', () => {
    const { rows, cells } = one('S', [0.25, 0.75], true);
    assert.deepEqual(read(rows, cells).report.readAsFractions, []);
  });
  test('plain 0.8 + 0.8 stays percent as typed and is not listed', () => {
    assert.deepEqual(read(one('S', [0.8, 0.8]).rows).report.readAsFractions, []);
  });
  // a mixed scheme: first row percent-formatted (cell "1,4"), the others plain; the near-1 test judges the WHOLE scheme
  const mixed = (fmt: number, plains: number[]): ReturnType<typeof read> => {
    const rows = [SOA_HEADER, soaRow({ scheme: 'M', company: 'Co F', hold: fmt, mcap: 'Large Cap' }), ...plains.map((h, i) => soaRow({ scheme: 'M', company: 'Co ' + i, hold: h, mcap: 'Large Cap' }))];
    return read(rows, new Set(['1,4']));
  };
  test('mixed scheme (W-50b): the near-1 test judges the whole scheme, formatted cells as their fractions plus plain values as typed', () => {
    // formatted 50% + plain 0.25 / 0.25 (whole sum 1.0): 50 / 25 / 25, listed
    const a = mixed(0.5, [0.25, 0.25]);
    assert.deepEqual(stocks(a, 'M'), [25, 25, 50]);
    assert.equal(a.records['M']!.weight, 100);
    assert.equal(a.report.scale['M'], 'fraction');
    assert.deepEqual(a.report.readAsFractions, ['M']);
    // formatted 50% + plain 0.5 (1.0): 50 / 50, listed
    const b = mixed(0.5, [0.5]);
    assert.deepEqual(stocks(b, 'M'), [50, 50]);
    assert.deepEqual(b.report.readAsFractions, ['M']);
    // refused, with no weights: formatted 99% + plain 1 (1.99), formatted 50% + plain 0.25 / 0.75 (1.5), formatted 99.5% + plain 0.5 (1.495), formatted 40% + plain 0.3 (0.7)
    for (const [f, p] of [[0.99, [1]], [0.5, [0.25, 0.75]], [0.995, [0.5]], [0.4, [0.3]]] as Array<[number, number[]]>) {
      const r = mixed(f, p);
      refused(r, 'M');
      assert.equal(r.report.schemesRead, 0, String(f));
      assert.deepEqual(r.report.readAsFractions, [], String(f));
      assert.deepEqual(r.report.overHundred, [], String(f));
    }
    // formatted 50% + plain 50: the plain value is above 1, so percent as typed (step 2): 50 / 50, mixed, not listed
    const c = mixed(0.5, [50]);
    assert.deepEqual(stocks(c, 'M'), [50, 50]);
    assert.equal(c.report.scale['M'], 'mixed');
    assert.deepEqual(c.report.readAsFractions, []);
  });
  test('changed edge (W-50b): 201 plain rows of 0.005 add to a float just over 1.005 (true sum exactly 1.005): percent as typed on the base, fractions (0.5 each, weight 100.5) now', () => {
    const r = read(one('S', new Array<number>(201).fill(0.005)).rows);
    assert.deepEqual(r.report.readAsFractions, ['S']);
    assert.equal(r.records['S']!.weight, 100.5);
    assert.deepEqual(stocks(r, 'S').slice(0, 1), [0.5]);
    assert.deepEqual(r.report.overHundred, []);
  });
  test('rows adding to above 100 percent are returned as typed, never rescaled, and listed in the report', () => {
    const r = read([...one('Over', [60, 70]).rows, ...one('Fine', [60, 40]).rows.slice(1)]);
    assert.equal(r.records['Over']!.weight, 130);
    assert.deepEqual(stocks(r, 'Over'), [60, 70]);
    assert.deepEqual(r.report.overHundred, [{ scheme: 'Over', total: 130 }]);
  });
  test('a rounding difference at 100 is not listed (0.5 point tolerance)', () => {
    assert.deepEqual(read(one('S', [33.3, 33.3, 33.7]).rows).report.overHundred, []);
  });
  test('an ambiguous scheme does not stop another scheme of the file; a percent-formatted cell beside plain percent cells is read each by its own format', () => {
    const rows = [SOA_HEADER, ...twoRows('Amb', 0.3, 0.3), ...twoRows('Ok', 25, 75), ...twoRows('Mix', 0.5, 20)];
    const mixCell = new Set(['5,4']); // the 0.5 of Mix, formatted as a percentage: 50
    const r = read(rows, mixCell);
    refused(r, 'Amb');
    assert.deepEqual(stocks(r, 'Ok'), [25, 75]);
    assert.deepEqual(stocks(r, 'Mix'), [20, 50]);
    assert.equal(r.report.scale['Mix'], 'mixed');
  });
  test('the workbook path reads the number format: percent-formatted cells are fractions, plain 0.3 / 0.3 in the same file is refused and plain 0.25 / 0.75 is read as fractions (also when the sheet starts at B3)', () => {
    const rows = [SOA_HEADER, ...twoRows('Fmt', 0.25, 0.75), ...twoRows('Plain', 0.3, 0.3), ...twoRows('Frac', 0.25, 0.75)];
    for (const origin of ['A1', 'B3']) {
      const l = loadSoaLookthrough(bytes([['S', rows]], holdingCells(rows, 'Fmt'), origin), 'x.xlsx', X);
      assert.ok(!isClientUploadError(l), origin);
      if (isClientUploadError(l)) continue;
      assert.deepEqual(l.records['Fmt']!.stocks.map((x) => x[1]).sort((a, b) => a - b), [25, 75], origin);
      assert.equal(l.records['Plain'], undefined, origin);
      assert.deepEqual(l.report.unreadable.map((u) => u.scheme), ['Plain'], origin);
      assert.deepEqual(l.records['Frac']!.stocks.map((x) => x[1]).sort((a, b) => a - b), [25, 75], origin);
      assert.deepEqual(l.report.readAsFractions, ['Frac'], origin);
    }
  });
});

// W-73 (reviews of 7 Dec, H1 and H3). Known answers, by hand: 60 + 40 = 100 (accepted); 600 + 500 = 1,100, above the cap of
// 1,000 (refused); 600 + 400 = 1,000 exactly (accepted: the rule is "above"); 1e308 + 1e308 overflows to Infinity only on the
// sum (refused, "not a finite number"); 50 + 49.5 + 0.5 = 100 (accepted, one small-value note); 70 + 40 with -10 left out =
// 110 (accepted, one negative row).
describe('client statement reader: an impossible total is refused (W-73 item 1)', () => {
  const one = (scheme: string, holds: unknown[], cat = 'PMS') => holds.map((h, i) => soaRow({ cat, scheme, company: `Co ${i} Ltd.`, hold: h, sector: 'IT', mcap: 'Large Cap' }));
  const absurd = /e\+|Infinity|NaN|2e300|\d{5,}/;
  test('the cap is the Moderator\'s default awaiting the owner: 1,000', () => {
    assert.equal(SOA_TOTAL_CAP_PCT, 1000);
  });
  test('60 + 40: accepted, total 100 (unchanged)', () => {
    const r = read([SOA_HEADER, ...one('Plain PMS', [60, 40])]);
    assert.equal(r.records['Plain PMS']!.weight, 100);
    assert.deepEqual(r.report.unreadable, []);
  });
  test('600 + 500 (1,100): refused, the reason says "more than 1,000%" and prints no figure of the rows; the other scheme is read', () => {
    const r = read([SOA_HEADER, ...one('Big PMS', [600, 500]), ...alphaRows()]);
    assert.deepEqual(Object.keys(r.records), ['Alpha PMS Flexi']);
    assert.equal(r.report.unreadable.length, 1);
    assert.equal(r.report.unreadable[0]!.scheme, 'Big PMS');
    assert.match(r.report.unreadable[0]!.reason, /Holding\(%\) column adds to more than 1,000%/);
    assert.doesNotMatch(r.report.unreadable[0]!.reason, /1,100|1100/);
    assert.equal(r.report.schemesRead, 1);
    assert.equal(r.report.rowsRead, 4, 'the refused scheme\'s rows are not counted as used');
  });
  test('W-73b: 254 + 111.6 + 196.8 + 437.6 (exactly 1,000; 1000.0000000000001 in floating point) is accepted: the cap is judged at two decimals', () => {
    assert.ok(254 + 111.6 + 196.8 + 437.6 > 1000, 'the float sum is just above 1,000');
    const r = read([SOA_HEADER, ...one('Float PMS', [254, 111.6, 196.8, 437.6])]);
    assert.deepEqual(r.report.unreadable, []);
    assert.equal(r.records['Float PMS']!.weight, 1000);
  });
  const SMILE = String.fromCodePoint(0x1f600); // one code point, two UTF-16 units
  test('W-73b: a scheme name in a refusal detail is cut at 120 characters, never inside a surrogate pair', () => {
    const name = 'P'.repeat(119) + SMILE + 'Q'.repeat(80) + ' PMS';
    const l = loadSoaLookthrough(bytes([['S', [SOA_HEADER, ...one(name, [600, 500])]]]), 'f.xlsx', X);
    assert.ok(isClientUploadError(l));
    if (isClientUploadError(l)) assert.ok(l.detail![0]!.startsWith('P'.repeat(119) + SMILE + '... (204 characters): its Holding(%)'), l.detail![0]!.slice(0, 160));
    assert.equal(cutName('a'.repeat(120)), 'a'.repeat(120));
    assert.equal(cutName('a'.repeat(119) + SMILE + 'b'), 'a'.repeat(119) + SMILE + '... (121 characters)');
  });
  test('600 + 400 (exactly 1,000): accepted, listed as over 100', () => {
    const r = read([SOA_HEADER, ...one('Edge PMS', [600, 400])]);
    assert.equal(r.records['Edge PMS']!.weight, 1000);
    assert.deepEqual(plain(r.report.overHundred), [{ scheme: 'Edge PMS', total: 1000 }]);
  });
  for (const [label, holds, words] of [
    ['1e308 + 1e308 (overflow only on the sum: W-73b, the simpler true sentence)', [1e308, 1e308], /adds to more than 1,000%/],
    ['9e307 + 9e307 (overflow only on the sum)', [9e307, 9e307], /adds to more than 1,000%/],
    ['600 + 400.01 (1,000.01)', [600, 400.01], /adds to more than 1,000%/],
    ['2e300', [2e300], /more than 1,000%/],
    ['5e20 + 6e20', [5e20, 6e20], /more than 1,000%/],
    ['a cell of text "Infinity"', ['Infinity', 50], /not a finite number/],
    ['a cell holding NaN', [Number.NaN, 50], /not a finite number/],
    ['a cell holding Infinity', [Number.POSITIVE_INFINITY, 50], /not a finite number/],
  ] as Array<[string, unknown[], RegExp]>) {
    test(`${label}: refused with a true reason and no absurd figure`, () => {
      const r = read([SOA_HEADER, ...one('Huge PMS', holds), ...alphaRows()]);
      assert.deepEqual(Object.keys(r.records), ['Alpha PMS Flexi']);
      const u = r.report.unreadable.find((x) => x.scheme === 'Huge PMS')!;
      assert.ok(u, JSON.stringify(r.report.unreadable));
      assert.match(u.reason, words);
      assert.match(u.reason, /Holding\(%\)/);
      assert.doesNotMatch(u.reason, absurd);
    });
  }
  test('-1e308 beside normal rows: the negative row is left out (counted), the scheme reads 60 + 30 = 90, no refusal', () => {
    const r = read([SOA_HEADER, ...one('Hedge PMS', [60, 30, -1e308])]);
    assert.equal(r.records['Hedge PMS']!.weight, 90);
    assert.deepEqual(plain(r.report.negativeRows), { 'Hedge PMS': 1 });
  });
  test('1e-300 + 60: the tiny row reads as 0 and is skipped as zero (not as negative); the scheme reads 60', () => {
    const r = read([SOA_HEADER, ...one('Tiny PMS', [1e-300, 60])]);
    assert.equal(r.records['Tiny PMS']!.weight, 60);
    assert.deepEqual(plain(r.report.negativeRows), {});
  });
  test('the fractions rule is applied first: 0.25 + 0.75 still reads as fractions (100), percent-formatted 6 + 5 (600% + 500%) is refused', () => {
    const r = read([SOA_HEADER, ...one('Frac PMS', [0.25, 0.75])]);
    assert.equal(r.records['Frac PMS']!.weight, 100);
    const rows = [SOA_HEADER, ...twoRows('Fmt AIF', 6, 5)];
    const f = read(rows, holdingCells(rows, 'Fmt AIF'));
    assert.deepEqual(Object.keys(f.records), []);
    assert.match(f.report.unreadable[0]!.reason, /more than 1,000%/);
  });
  test('the workbook path: a file whose only scheme is refused for its total names the reason, no absurd figure', () => {
    const l = loadSoaLookthrough(bytes([['S', [SOA_HEADER, ...one('Huge PMS', [1e308, 1e308])]]]), 'f.xlsx', X);
    assert.ok(isClientUploadError(l));
    if (isClientUploadError(l)) {
      assert.equal(l.reason, 'no-records');
      assert.match(l.message, /a Holding\(%\) total the page can use/);
      assert.equal(l.detail!.length, 1);
      assert.match(l.detail![0]!, /^Huge PMS: .*adds to more than 1,000%/);
      assert.doesNotMatch(l.message + l.detail!.join(' '), absurd);
    }
  });
});

describe('client statement reader: negative rows are counted per scheme (W-73 item 4)', () => {
  const one = (scheme: string, holds: unknown[]) => holds.map((h, i) => soaRow({ scheme, company: `Co ${i} Ltd.`, hold: h, sector: 'IT', mcap: 'Large Cap' }));
  test('70, 40, -10: read on 70 and 40 (110), one negative row counted for the scheme', () => {
    const r = read([SOA_HEADER, ...one('Neg PMS', [70, 40, -10]), ...alphaRows()]);
    assert.equal(r.records['Neg PMS']!.weight, 110);
    assert.deepEqual(plain(r.report.negativeRows), { 'Neg PMS': 1 });
    assert.equal(r.report.rowsSkipped['holding-zero-or-negative'], 1, 'the existing count is unchanged');
  });
  test('a zero row is not counted as negative; two negatives are two', () => {
    const r = read([SOA_HEADER, ...one('Two PMS', [70, 0, -5, -1, 30])]);
    assert.deepEqual(plain(r.report.negativeRows), { 'Two PMS': 2 });
    assert.equal(r.report.rowsSkipped['holding-zero-or-negative'], 3);
  });
  test('"no usable row" says how many rows were negative (singular and plural); none negative says nothing more', () => {
    const r = read([SOA_HEADER, ...one('One Neg', [-10]), ...one('Two Neg', [-10, -5, 0]), ...one('Blank Rows', ['', 0]), ...alphaRows()]);
    const reason = (s: string) => r.report.unreadable.find((u) => u.scheme === s)!.reason;
    assert.equal(reason('One Neg'), 'no row with a usable holding: 1 row has a negative Holding(%)');
    assert.equal(reason('Two Neg'), 'no row with a usable holding: 2 rows have a negative Holding(%)');
    assert.equal(reason('Blank Rows'), 'no row with a usable holding');
  });
});

describe('client statement reader: values under 1 that would bring the total to about 100 if they were fractions (W-73b)', () => {
  const one = (scheme: string, holds: unknown[], company = (i: number) => `Co ${i} Ltd.`) => holds.map((h, i) => soaRow({ scheme, company: company(i), hold: h, sector: 'IT', mcap: 'Large Cap' }));
  // Known answers, by hand: 50 + 49.5 + 0.5 = 100 (already about 100: no note); 50 + 0.3 + 0.2 = 50.5, and 50 + 30 + 20 = 100
  // (note, total 50.5); 3.5 + 2.1 + 0.4 = 6, and 3.5 + 2.1 + 40 = 45.6 (no note); 15 + 14 + 13 + 12 + 12 + 11 + 11 + 11.2 + 0.8 =
  // 100 (already about 100: no note); 50 + cash 0.3 + 0.2 = 50.5, and with the cash line left as typed 70.3 (no note).
  test('50, 49.5, 0.5: accepted as typed (100), no note (the typed total is already about 100)', () => {
    const r = read([SOA_HEADER, ...one('Small PMS', [50, 49.5, 0.5])]);
    assert.equal(r.records['Small PMS']!.weight, 100);
    assert.deepEqual(plain(r.report.smallBesideLarge), []);
  });
  test('50, 0.3, 0.2: read as typed (50.5), listed with its typed total', () => {
    const r = read([SOA_HEADER, ...one('Mistyped PMS', [50, 0.3, 0.2])]);
    assert.equal(r.records['Mistyped PMS']!.weight, 50.5);
    assert.deepEqual(plain(r.report.smallBesideLarge), [{ scheme: 'Mistyped PMS', total: 50.5 }]);
  });
  test('not listed: 3.5, 2.1, 0.4; the 9-row statement with 0.8; a cash line under 1; a scheme read as fractions; 99.5 + 0.4', () => {
    const rows = [SOA_HEADER, ...one('Lakhs PMS', [3.5, 2.1, 0.4]), ...one('Nine PMS', [15, 14, 13, 12, 12, 11, 11, 11.2, 0.8]),
      ...one('Cash PMS', [50, 0.3, 0.2], (i) => (i === 1 ? 'Cash' : `Co ${i} Ltd.`)), ...one('Frac PMS', [0.25, 0.75]), ...one('Near PMS', [99.5, 0.4])];
    const r = read(rows);
    assert.equal(r.records['Nine PMS']!.weight, 100);
    assert.equal(r.records['Lakhs PMS']!.weight, 6);
    assert.deepEqual(plain(r.report.smallBesideLarge), []);
  });
});
