// covers: E-92 E-30 (the category-to-benchmark table and its lookup, app/src/engine/classify/benchmarks.ts)
// Known answers hand-worked on invented category names and rows. The matrix names data/owner/category-benchmarks.json
// (it does not exist) and an engine/returns module: the table is app/src/engine/classify/tables/category-benchmarks.json
// and the code is engine/classify/benchmarks.ts. Already tested elsewhere (re-pointed, not repeated):
// tests/unit/classify/classifier.test.ts (the named categories give their index; the legacy lookup restated, 36 rows).
// New here: the two key functions by hand, the lookup on a SYNTHETIC rows array, and the "copied unchanged" claim.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { benchmarkOf, BENCHMARK_ROWS, categoryKey, indexKey, type BenchmarkRow } from '../../../app/src/engine/classify/benchmarks.ts';
import { REPO } from '../../helpers/pptxgenjs.ts';

const row = (category: string, benchmark: string, source = 'synthetic'): BenchmarkRow => ({ category, benchmark, source });

describe('categoryKey (E-92)', () => {
  test('"Large & Mid Cap Funds" gives largeandmidcap', () => {
    // lower case: "large & mid cap funds"; "&" to "and": "large and mid cap funds"; non-alphanumeric runs to one
    // space (none left); trailing " funds" dropped: "large and mid cap"; spaces removed: "largeandmidcap".
    assert.equal(categoryKey('Large & Mid Cap Funds'), 'largeandmidcap');
    // the same key from the three other spellings: "and" written out, singular "Fund", no suffix
    assert.equal(categoryKey('Large and Mid Cap Funds'), 'largeandmidcap');
    assert.equal(categoryKey('Large & Mid Cap Fund'), 'largeandmidcap');
    assert.equal(categoryKey('  LARGE & MID CAP '), 'largeandmidcap');
  });
  test('punctuation runs become one space, then vanish: "Alpha / Beta - Gamma" gives alphabetagamma', () => {
    // lower case "alpha / beta - gamma"; each non-alphanumeric run (" / ", " - ") to one space: "alpha beta gamma";
    // no " fund" suffix; spaces removed: "alphabetagamma".
    assert.equal(categoryKey('Alpha / Beta - Gamma'), 'alphabetagamma');
  });
  test('only a trailing "fund" or "funds" is dropped: "Fund Of Funds" gives fundof', () => {
    // lower case "fund of funds"; the trailing " funds" is dropped once: "fund of"; spaces removed: "fundof".
    assert.equal(categoryKey('Fund Of Funds'), 'fundof');
    // a middle word is kept: "funds alpha" has no trailing fund(s): "fundsalpha"
    assert.equal(categoryKey('Funds Alpha'), 'fundsalpha');
  });
  test('nothing in, empty key out', () => {
    assert.equal(categoryKey(''), '');
    assert.equal(categoryKey(null), '');
    assert.equal(categoryKey(undefined), '');
    assert.equal(categoryKey(' - '), '');
  });
});

describe('indexKey (E-92)', () => {
  test('"Nifty 100 - TRI" gives nifty100, the same as "NIFTY 100 TRI"', () => {
    // lower case "nifty 100 - tri"; the whole word "tri" dropped: "nifty 100 - "; non-alphanumerics dropped: "nifty100".
    assert.equal(indexKey('Nifty 100 - TRI'), 'nifty100');
    // "NIFTY 100 TRI": "nifty 100 tri" -> "nifty 100 " -> "nifty100"
    assert.equal(indexKey('NIFTY 100 TRI'), 'nifty100');
    assert.equal(indexKey('Nifty 100 - TRI'), indexKey('NIFTY 100 TRI'));
  });
  test('"tri" is dropped only as a whole word: "Entrice Index" keeps its letters', () => {
    // lower case "entrice index"; "tri" is inside "entrice" with letters on both sides, so no word boundary: kept;
    // spaces dropped: "entriceindex".
    assert.equal(indexKey('Entrice Index'), 'entriceindex');
    assert.equal(indexKey(null), '');
  });
});

describe('benchmarkOf on synthetic rows (E-92)', () => {
  test('one row: its index, the key of the index and the row\'s source', () => {
    const rows = [row('Alpha Funds', 'Index One - TRI', 'synthetic-file-a')];
    // "Alpha Fund" -> "alpha"; "Alpha Funds" -> "alpha": one row; index key: "index one - tri" -> "index one - " -> "indexone"
    assert.deepEqual(benchmarkOf('Alpha Fund', rows), { benchmark: 'Index One - TRI', indexKey: 'indexone', source: 'synthetic-file-a' });
  });
  test('two rows of one category naming different indexes give no benchmark and name both', () => {
    const rows = [row('Alpha Funds', 'Index One - TRI'), row('Alpha Fund', 'Index Two TRI')];
    // both rows key to "alpha"; their index keys "indexone" and "indextwo" differ: a conflict, never the first row
    assert.deepEqual(benchmarkOf('Alpha', rows), {
      benchmark: null,
      reason: 'the reference tables name different indexes for "Alpha": Index One - TRI; Index Two TRI',
    });
  });
  test('two rows naming the same index in two spellings give that index (the first row\'s spelling)', () => {
    const rows = [row('Alpha Funds', 'Index One - TRI', 'file-a'), row('Alpha', 'INDEX ONE TRI', 'file-b')];
    // both index keys are "indexone": one index, so the first row stands
    assert.deepEqual(benchmarkOf('Alpha', rows), { benchmark: 'Index One - TRI', indexKey: 'indexone', source: 'file-a' });
  });
  test('a category with no row gets none, with the label as written (trimmed); an empty label says so', () => {
    const rows = [row('Alpha Funds', 'Index One - TRI')];
    assert.deepEqual(benchmarkOf('  Zeta Fund ', rows), { benchmark: null, reason: 'no benchmark is documented for "Zeta Fund"' });
    // no first-match substring: "Alp" is not "Alpha"
    assert.equal(benchmarkOf('Alp', rows).benchmark, null);
    for (const empty of ['', '   ', null, undefined]) assert.deepEqual(benchmarkOf(empty, rows), { benchmark: null, reason: 'no category given' });
    assert.deepEqual(benchmarkOf('Alpha', []), { benchmark: null, reason: 'no benchmark is documented for "Alpha"' });
  });
});

describe('the table is the two reference maps, copied unchanged (E-92)', () => {
  const read = (f: string): Record<string, string> => JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', f), 'utf8'));
  test('rows = the 15 pairs of MF_CAT_BM then the 21 pairs of BENCHMARKS, each with its file as source', () => {
    // 15 + 21 = 36 pairs (the counts are of the two committed files); the rows carry exactly those pairs
    const want = [
      ...Object.entries(read('MF_CAT_BM.json')).map(([category, benchmark]) => ({ category, benchmark, source: 'data/refdata/MF_CAT_BM.json' })),
      ...Object.entries(read('BENCHMARKS.json')).map(([category, benchmark]) => ({ category, benchmark, source: 'data/refdata/BENCHMARKS.json' })),
    ];
    assert.equal(want.length, 15 + 21);
    const key = (r: BenchmarkRow): string => JSON.stringify([r.category, r.benchmark, r.source]);
    assert.deepEqual([...BENCHMARK_ROWS].map(key).sort(), want.map(key).sort());
  });
});
