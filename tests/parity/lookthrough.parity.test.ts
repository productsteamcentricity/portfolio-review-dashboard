// covers: E-23 E-33 E-34 E-35 E-36 E-37 E-38 E-39 E-40 KI-041 KI-055 KI-129 KI-343 KI-344 KI-345 KI-346 KI-347 KI-348 OD-7 OD-32 OD-34 M4
// Parity of the equity and debt look-through (app/src/engine/lookthrough/*) with the legacy computeReview() analytics
// (index.html 07_engine.js, through tools/engine-host.js), on the aggregation parity fixtures and on a sweep book of
// about 280 holdings named after schemes of every analytics block, and on two-row books that each meet one difference
// (edgeBooks). Both sides read the committed reference data. Three layers (lookthrough-compare.ts): which record each
// holding uses, every figure with the legacy's records on both sides, and the exclusions by holding and reason class. The
// overlap (E-40) and the fund houses (E-23) are compared beside them (overlap-compare.ts).
// Every difference must match an entry of tests/parity/lookthrough-ledger.json and every entry must be used.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bookBytes, loadLegacyHost, overviewVariants, sampleFixtures, SYNTHETIC_BOOK, syntheticFixtures } from '../fixtures/make-books.ts';
import { committedLookthroughContext, committedRatingMap, edgeBooks, holdingsOf, sweepBook } from '../helpers/lookthrough.ts';
import { compareAmc, compareOverlap, overlapBooks } from './overlap-compare.ts';
import { compareExclusions, compareMaths, compareRecords, entriesFor, legacyReview, pairRows, type LtDiff, type LtLedger } from './lookthrough-compare.ts';
import { REPO } from '../helpers/sheetjs.ts';

const ledger = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'lookthrough-ledger.json'), 'utf8')) as LtLedger;
const diffs: LtDiff[] = [];
const compared: Array<{ id: string; holdings: number; equity: boolean; debt: boolean; overlapPairs: number; arbitragePairs: number; houses: number }> = [];

before(() => {
  const host = loadLegacyHost();
  const sample = sampleFixtures(host);
  const fixtures = [
    ...syntheticFixtures(host.XLSX), ...sample.fixtures,
    ...overviewVariants(host.XLSX, SYNTHETIC_BOOK, 'syn'), ...overviewVariants(host.XLSX, sample.book, 'family-a'),
    { id: 'sweep', description: 'schemes of every analytics block', bytes: bookBytes(host.XLSX, sweepBook()) },
    ...[...edgeBooks(), ...overlapBooks()].map((e) => ({ id: e.id, description: e.description, bytes: bookBytes(host.XLSX, e.book) })),
  ].filter((f) => !/-hostile$/.test(f.id));
  const ctx = committedLookthroughContext();
  const map = committedRatingMap();
  for (const f of fixtures) {
    const holdings = holdingsOf(f.bytes, host.XLSX, 'answers' in f ? f.answers : undefined).filter((h) => h.inclusion.status === 'included');
    const { rows, model } = legacyReview(host, f.bytes, holdings);
    const pairs = pairRows(holdings, rows);
    if (pairs.length === 0) continue;
    assert.equal(pairs.length, holdings.length, f.id);
    const overlap = compareOverlap(f.id, pairs, rows, model, ctx);
    compared.push({ id: f.id, holdings: pairs.length, equity: model.equityAnalytics.hasData, debt: model.debtAnalytics.hasData, overlapPairs: overlap.stats.pairs, arbitragePairs: overlap.stats.arbitragePairs, houses: model.amc.rows.length });
    diffs.push(...compareRecords(f.id, pairs, ctx), ...compareMaths(f.id, pairs, model, ctx, map), ...compareExclusions(f.id, pairs, model, ctx),
      ...overlap.diffs, ...compareAmc(f.id, holdings, model));
  }
});

describe(`look-through parity (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('the comparison has something to compare', () => {
    /* CR-0076: of the live page's more than 20,000 pairs, those with an arbitrage fund are not in the new matrix (LT-25) */
    const sweep = compared.find((c) => c.id === 'sweep')!;
    assert.ok(sweep.overlapPairs + sweep.arbitragePairs > 20000 && sweep.overlapPairs > 18000, `${sweep.overlapPairs} pairs compared, ${sweep.arbitragePairs} with an arbitrage fund`);
    assert.ok(compared.filter((c) => c.houses > 0).length >= 5 && compared.find((c) => c.id === 'edge-houses')!.houses >= 35, 'overlap pairs and fund houses');
    const both = compared.filter((c) => c.equity && c.debt).length;
    assert.ok(compared.length >= 40 && both >= 20, `${compared.length} fixtures, ${both} with both blocks`);
    assert.ok(compared.find((c) => c.id === 'sweep')!.holdings >= 270);
    assert.deepEqual(edgeBooks().map((e) => compared.find((c) => c.id === e.id)?.holdings), edgeBooks().map(() => 2), 'every edge book is compared whole');
  });

  test('every difference is classified, and every ledger entry is used', () => {
    assert.equal(ledger.schema, 'parity-ledger-v1');
    assert.equal(new Set(ledger.entries.map((e) => e.id)).size, ledger.entries.length);
    const used = new Set<string>();
    const open: string[] = [];
    for (const d of diffs) {
      const es = entriesFor(d, ledger);
      if (es.length === 0) open.push(`${d.fixture} ${d.kind} ${d.label}: legacy=${JSON.stringify(d.legacy)} new=${JSON.stringify(d.new)}`);
      for (const e of es) used.add(e.id);
    }
    assert.deepEqual(open.slice(0, 40), []);
    assert.deepEqual(ledger.entries.map((e) => e.id).filter((id) => !used.has(id)), [], 'unused ledger entries');
  });
});
