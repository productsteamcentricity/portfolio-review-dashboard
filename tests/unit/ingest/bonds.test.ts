// covers: E-10 U-12 KI-056 KI-023 NEW-10 OD-11 M2.3
// The direct-bonds reader (app/src/ingest/bonds.ts) on synthetic files. Answers worked out by hand: a bond with tranches
// of 60 (CRISIL AAA) and 40 (ICRA AA+) has rating shares 60 and 40, weight 100; a vendor Debt Analytics file gives exactly
// the records readDebtAnalytics gives (NEW-10), never the simple layout's.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isRatingLike, loadBonds, readBonds } from '../../../app/src/ingest/bonds.ts';
import { readDebtAnalytics } from '../../../app/src/ingest/vendor/analytics.ts';
import { isClientUploadError, type ClientSheetJS } from '../../../app/src/ingest/client-workbook.ts';
import { ANALYTICS_HEADER, debtFile } from '../../fixtures/make-analytics.ts';
import { BONDS_HEADER, bondsFile } from '../../fixtures/make-client-uploads.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import fs from 'node:fs';

const X = loadSheetJS() as unknown as ClientSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function bytes(rows: unknown[][]): Uint8Array {
  const wb = X.utils['book_new']!();
  X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), 'Sheet1');
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));
const read = (rows: unknown[][]) => { const r = readBonds(rows); assert.ok(r.ok, r.ok ? '' : r.reason); return r.ok ? r : (null as never); };

describe('direct bonds reader, simple layout', () => {
  test('tranches summed per instrument; issuer through parseIssuer; agency prefixes kept as written; blank rating is Unrated', () => {
    const r = read(bondsFile());
    assert.deepEqual(plain(r.records['7.18% GOI 2033']), { sector: {}, rating: { SOV: 100 }, issuer: { 'Government of India': 100 }, weight: 100, uploaded: true });
    assert.deepEqual(plain(r.records['HDFC Bank NCD 2030']), { sector: {}, rating: { 'CRISIL AAA': 60, 'ICRA AA+': 40 }, issuer: { 'HDFC Bank Ltd.': 100 }, weight: 100, uploaded: true });
    assert.deepEqual(plain(r.records['Delta Finance NCD']), { sector: {}, rating: { Unrated: 100 }, issuer: { 'Delta Finance Ltd': 100 }, weight: 100, uploaded: true });
    assert.equal(r.report.layout, 'simple');
    assert.equal(r.report.recordsRead, 3);
    assert.equal(r.report.rowsRead, 4);
  });

  test('a vendor Debt Analytics file is never read as the simple layout and gives the records readDebtAnalytics gives (NEW-10)', () => {
    assert.ok(ANALYTICS_HEADER.some((h) => /^instrument/i.test(h)), 'the vendor header holds "Instrument YTM (%)"');
    const r = read(debtFile());
    const want = readDebtAnalytics(debtFile());
    assert.ok(want.ok);
    assert.equal(r.report.layout, 'vendor');
    const stripped = Object.fromEntries(Object.entries(r.records).map(([k, v]) => { const { uploaded, ...rest } = v; assert.equal(uploaded, true); return [k, rest]; }));
    assert.deepEqual(plain(stripped), plain(want.ok ? want.schemes : null));
  });

  test('the strict header test: "Instrument ..." first and "...Allocation..." second, else it is not the simple layout', () => {
    const swapped = [['Instrument YTM (%)', 'Company', 'Rating', 'Issuer'], ['x', 5, 'AAA', 'y']];
    const r = readBonds(swapped);
    assert.ok(!r.ok);
    if (!r.ok) { assert.match(r.reason, /looked for the simple bonds sheet/); assert.match(r.reason, /Debt Analytics/); }
    const noIssuer = readBonds([['Instrument Name', '% Allocation', 'Rating'], ['x', 5, 'AAA']]);
    assert.ok(!noIssuer.ok && /no heading for: Issuer/.test(noIssuer.reason));
  });

  test('a rating that is not a rating refuses the whole file with its rows; nothing is read', () => {
    const rows = [...bondsFile(), ['Odd Bond', 50, 'Hello World', ''], ['Date Bond', 50, 7.5, '']];
    const r = readBonds(rows);
    assert.ok(!r.ok && r.kind === 'ratings');
    if (!r.ok) { assert.deepEqual(r.detail, ['row 6: "Hello World"', 'row 7: "7.5"']); }
    const l = loadBonds(bytes(rows), 'client bonds.xlsx', X);
    assert.ok(isClientUploadError(l));
    if (isClientUploadError(l)) { assert.equal(l.reason, 'unusable-ratings'); assert.doesNotMatch(l.message, /client bonds/); }
  });

  test('rating-like labels: grades with or without agency and suffix, and the vendor labels', () => {
    for (const ok of ['AAA', 'AA+', 'A1+', 'BBB-', 'D', 'CRISIL AAA', 'ICRA AA+', 'IND AAA', 'AAA(CE)', 'AA(SO)', 'CARE A1+', 'SOV', 'Unrated', 'Cash & Equivalent', 'crisil  aa-']) assert.ok(isRatingLike(ok), ok);
    for (const bad of ['', 'Hello', '7.5', 'HDFC Bank', 'AAAA', 'Not rated yet', '2030-01-01']) assert.ok(!isRatingLike(bad), bad);
    const map = JSON.parse(fs.readFileSync(new URL('../../../data/owner/rating-map.json', import.meta.url), 'utf8')) as { grades: Array<{ label: string }>; labels: Array<{ label: string }> };
    for (const g of [...map.grades, ...map.labels]) assert.ok(isRatingLike(g.label), 'rating map label ' + g.label);
  });

  test('rating labels (F2): India Ratings, an outlook and the plain words for no rating are accepted; a grade followed by free text is not', () => {
    for (const ok of ['India Ratings AA+', 'INDIA RATINGS A1+', 'IndiaRatings AA', 'IND AA+', 'CRISIL AAA/Stable', 'AA+/Stable', 'ICRA AA-/Positive', 'CARE A+ / Negative', 'AAA/Developing', 'Not Rated', 'NOT  RATED', 'Unrated', 'AAA(CE)', 'AA (SO)', 'AA+ (IND)']) assert.ok(isRatingLike(ok), ok);
    for (const bad of ['AAA (some name)', 'AAA (John Smith)', 'D (Ravi)', 'AAA/Maybe', 'Not rated yet', 'AA+/Stable soon']) assert.ok(!isRatingLike(bad), bad);
    const r = read([BONDS_HEADER, ['Ind NCD', 100, 'India Ratings AA+', 'X Ltd.'], ['Out NCD', 100, 'CRISIL AAA/Stable', 'Y Ltd.'], ['NR NCD', 100, 'Not Rated', 'Z Ltd.']]);
    assert.deepEqual(plain(r.records['Ind NCD']!.rating), { 'India Ratings AA+': 100 });
    assert.deepEqual(Object.keys(r.records['Out NCD']!.rating), ['CRISIL AAA/Stable']);
    assert.equal(r.report.recordsRead, 3);
    const bad = readBonds([BONDS_HEADER, ['Free', 100, 'AAA (some name)', 'X Ltd.']]);
    assert.ok(!bad.ok && bad.kind === 'ratings');
  });

  test('allocation rules: blank on a single row is 100 (counted), blank among several, text and zero rows are skipped and counted', () => {
    const r = read([BONDS_HEADER,
      ['Solo', '', 'AAA', 'Alpha Ltd.'],
      ['Duo', '', 'AAA', 'Beta Ltd.'], ['Duo', 40, 'AA', 'Beta Ltd.'],
      ['Text', 'abc', 'AAA', 'Gamma Ltd.'], ['Zero', 0, 'AAA', 'Delta Ltd.'], ['', 10, 'AAA', 'Eps Ltd.'], ['Keep', '25%', 'AA', 'Zeta Ltd.']]);
    assert.deepEqual(Object.keys(r.records), ['Solo', 'Duo', 'Keep']);
    assert.equal(r.records['Solo']!.weight, 100);
    assert.deepEqual(plain(r.records['Duo']!.rating), { AA: 100 });
    assert.equal(r.records['Keep']!.weight, 25);
    assert.equal(r.report.blankAllocationRead100, 1);
    assert.deepEqual(r.report.rowsSkipped, { 'no-instrument-name': 1, 'allocation-not-a-number': 1, 'allocation-zero-or-negative': 1, 'allocation-blank-among-several-rows': 1 });
  });

  test('instrument names are not joined; near-names are reported; hostile names are safe', () => {
    const r = read([BONDS_HEADER, ['Alpha NCD 2030', 100, 'AAA', ''], ['ALPHA NCD  2030', 100, 'AAA', ''], ['__proto__', 100, 'AAA', '']]);
    assert.equal(Object.keys(r.records).length, 3);
    assert.deepEqual(r.report.nearNames, [['Alpha NCD 2030', 'ALPHA NCD  2030']]);
  });

  test('the issuer list is cut to the top 30', () => {
    const rows: unknown[][] = [BONDS_HEADER];
    for (let i = 0; i < 35; i++) rows.push(['Big Basket', 1 + i * 0.01, 'AAA', 'Issuer Number ' + String.fromCharCode(65 + (i % 26)) + i]);
    assert.equal(Object.keys(read(rows).records['Big Basket']!.issuer).length, 30);
  });

  test('the workbook path: both layouts load; junk, an oversize file and a file of neither layout are refused with the formats looked for', () => {
    const a = loadBonds(bytes(bondsFile()), 'b.xlsx', X);
    assert.ok(!isClientUploadError(a) && a.report.layout === 'simple');
    const v = loadBonds(bytes(debtFile()), 'd.xlsx', X);
    assert.ok(!isClientUploadError(v) && v.report.layout === 'vendor');
    const none = loadBonds(bytes([['Foo', 'Bar'], [1, 2]]), 'x.xlsx', X);
    assert.ok(isClientUploadError(none) && none.reason === 'not-this-layout' && /Allocation/.test(none.message) && /Scheme Name/.test(none.message));
    assert.ok(isClientUploadError(loadBonds(new Uint8Array([9, 9]), 'x', X)));
    const big = loadBonds(new Uint8Array(41 * 1024 * 1024), 'x', X);
    assert.ok(isClientUploadError(big) && big.reason === 'too-large');
  });
});
