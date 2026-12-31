// covers: CR-0076 E-40 E-131 KI-030
// CR-0076 (D491), the owner's words of 30 Dec 2026: "Leave them out". An arbitrage fund is in no overlap: no fund of the matrix, no
// pair, no closest or average pair, not in the overlap with an index, and it is not counted among the funds without a company list.
// By hand on the invented world of tests/helpers/arbitrage-world.ts:
//
//   Papa: HDFC Bank 28, Infosys 28    Quebec: HDFC Bank 50, Infosys 40    Hotel (a hybrid): HDFC Bank 25
//   Papa and Quebec min(28, 50) + min(28, 40) = 56    Papa and Hotel min(28, 25) = 25    Quebec and Hotel min(50, 25) = 25
//   As held before, Theta (HDFC Bank 30, Infosys 18) stood in three more pairs: 46 with Papa, 48 with Quebec, 25 with Hotel.
//
//   The index: the equity without the arbitrage fund is 4.6 Crore: HDFC Bank 1.59 (34.5652%), Infosys 1.24 (26.9565%), Cummins 0.84
//   (18.2609%). Against an index fund of HDFC Bank 20, Infosys 30, Cummins 5 and others: 20 + 26.9565 + 5 = 51.9565%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { OverlapResult } from '../../../app/src/model/lookthrough.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { comparedFunds, computeOverlap, NO_PAIR_ARBITRAGE, tickedFunds, withoutCompanyList } from '../../../app/src/engine/overlap.ts';
import { indexOverlap, scopeWeights, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { observationInputOf } from '../../../app/src/observations/adapter.ts';
import { deckReasonOf } from '../../../app/src/exports/pptx/deck-reasons.ts';
import { present } from '../../../app/src/engine/value.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, DELTA, HOTEL, KILO, OMEGA, PAPA, QUEBEC, SIERRA, THETA, type ArbRun } from '../../helpers/arbitrage-world.ts';

const pairs = (o: OverlapResult): Array<[string, string, number]> => o.pairs.map((p) => [o.funds[p.a]!.label, o.funds[p.b]!.label, p.pct.kind === 'value' ? p.pct.v : NaN]);
const notCovered = (r: ArbRun): Array<[string, string]> => r.family.overlap.notCovered.map((x) => [r.review.holdings.find((h) => h.id === x.holdingId)!.instrumentName, x.code]);
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);

describe('the overlap of a book with an arbitrage fund', () => {
  const r = arbRun(BOOK);
  test('the matrix and the pairs are those of the other funds: 56, 25 and 25', () => {
    assert.deepEqual(r.family.overlap.funds.map((f) => f.label), [PAPA, QUEBEC, HOTEL]);
    assert.deepEqual(pairs(r.family.overlap), [[PAPA, QUEBEC, 56], [PAPA, HOTEL, 25], [QUEBEC, HOTEL, 25]]);
    assert.equal(r.family.overlap.unavailable, null);
    assert.deepEqual(notCovered(r), [[THETA, 'arbitrage-fund']]);
    assert.equal(r.family.overlap.notCovered[0]!.reason, 'Arbitrage fund: left out of the overlap by rule');
    /* the same book without the fund: the same pairs, funds of the same weights but for the total they are a share of */
    assert.deepEqual(pairs(arbRun(BOOK_WITHOUT).family.overlap), pairs(r.family.overlap));
    assert.deepEqual([comparedFunds(r.family.overlap), tickedFunds(r.family.overlap, null)], [[0, 1], [0, 1]]);
  });
  test('every way an arbitrage fund is known: by its category, by its name alone, with no record, with a record that cannot be split; a fund of funds stays a fund of funds', () => {
    const b = arbRun([arbRow(PAPA, 1), arbRow(QUEBEC, 1), arbRow(THETA, 1, { cat: '' }), arbRow(CHI, 1, { asset: 'Equity' }), arbRow(OMEGA, 1), arbRow(SIERRA, 1), arbRow(KILO, 1)]);
    assert.deepEqual(b.family.overlap.funds.map((f) => f.label), [PAPA, QUEBEC]);
    assert.deepEqual(notCovered(b), [[THETA, 'arbitrage-fund'], [CHI, 'arbitrage-fund'], [OMEGA, 'arbitrage-fund'], [SIERRA, 'arbitrage-fund'], [KILO, 'fund-of-funds']]);
    assert.deepEqual(withoutCompanyList(b.family.overlap.notCovered).map((x) => x.code), ['fund-of-funds']);
  });
  test('a scope left with one other fund, or with none, says the arbitrage funds are why; a scope whose other funds have no list says that', () => {
    const why = (...book: Parameters<typeof arbRow>[]): [string, string] | null => {
      const u = arbRun(book.map((a) => arbRow(...a))).family.overlap.unavailable;
      return u ? [u.status, u.reason] : null;
    };
    assert.deepEqual(why([PAPA, 1], [THETA, 1]), [STATUS.NOT_APPLICABLE, NO_PAIR_ARBITRAGE]);
    assert.deepEqual(why([THETA, 1], [CHI, 1], [DELTA, 1]), [STATUS.NOT_APPLICABLE, NO_PAIR_ARBITRAGE]);
    assert.deepEqual(why([THETA, 1]), [STATUS.NOT_APPLICABLE, 'the scope holds fewer than two funds with equity']);
    assert.deepEqual(why([PAPA, 1]), [STATUS.NOT_APPLICABLE, 'the scope holds fewer than two funds with equity']);
    assert.deepEqual(why([PAPA, 1], ['Unknown Focused Fund-Reg(G)', 1], [THETA, 1]), [STATUS.NOT_AVAILABLE, 'fewer than two funds of the scope have a company list']);
    /* the deck prints that reason as it is: no dash and no "could not be assessed" without a cause */
    assert.equal(deckReasonOf('overlap.pairs', STATUS.NOT_APPLICABLE, NO_PAIR_ARBITRAGE), NO_PAIR_ARBITRAGE);
    assert.equal(NO_PAIR_ARBITRAGE, 'arbitrage funds are left out, and fewer than two other funds with equity are held');
  });
  test('the pairs the observations read, and their count of funds without a company list, hold none of them', () => {
    const m = observationInputOf(r.family, 'RO', '2026-12-30').metrics;
    const value = (k: string): unknown => { const x = m[k]!; assert.equal(x.kind, 'value', k); return (x as { v: unknown }).v; };
    assert.deepEqual(value('overlap.notCovered'), { holdings: 0 });
    assert.ok(!JSON.stringify([m['overlap.pairs'], m['overlap.funds']]).includes(THETA));
    const more = arbRun([...BOOK, arbRow(KILO, 1)]);
    assert.deepEqual((observationInputOf(more.family, 'RO', '2026-12-30').metrics['overlap.notCovered'] as { v: unknown }).v, { holdings: 1 });
  });
  test('the overlap is read off the holdings, whatever the scope: the engine called alone leaves the fund out too', () => {
    const items = itemsOf(r.review.holdings, new Map(r.result.holdings.map((x) => [x.holdingId, x] as const)));
    assert.deepEqual(pairs(computeOverlap(items)), pairs(r.family.overlap));
  });
});

describe('the overlap with an index', () => {
  const w = new Map([['isin:INE040A01034', 20], ['isin:INE009A01021', 30], ['isin:INE298A01020', 5], ['name:others', 45]]);
  const proxy = { index: 'Nifty 500', choice: { kind: 'proxy', index: 'Nifty 500', fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 1, ruleVersion: 1 },
    holdings: { weights: w, keyedPct: 100, keyedShare: 1 }, asOn: present(20757, 'date', { sources: ['VINTAGE'], method: 'test' }), footnote: 'test' } as unknown as IndexProxy;
  test('it is that of the equity without the arbitrage funds: 51.9565, not a figure their cash lowers', () => {
    const r = arbRun(BOOK).family.equity, without = arbRun(BOOK_WITHOUT).family.equity;
    const a = scopeWeights(r), b = scopeWeights(without);
    assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort());
    for (const [k, x] of b) near(a.get(k)!, x, k);
    near(a.get('isin:INE040A01034')!, (1.59 / 4.6) * 100, 'HDFC Bank');
    const o = indexOverlap(r, proxy).overlap;
    assert.equal(o.kind, 'value');
    near((o as { v: number }).v, 20 + (1.24 / 4.6) * 100 + 5, 'the overlap');
  });
  test('a scope of arbitrage funds alone has no company to compare: no figure, never 0', () => {
    const o = indexOverlap(arbRun([arbRow(THETA, 1)]).family.equity, proxy).overlap;
    assert.equal(o.kind, 'missing');
  });
});
