// covers: E-18 CIO-E3 insights stage 3 liquidity buckets
// W-215 (stage 3, page 12): every holding placed in a liquidity bucket by its own terms (insights/stage3/liquidity.ts) and
// CIO-E3 on the fixture books of tests/fixtures/stage3-books.ts (book LQ and its variants; the note works out each figure):
// the right buckets and shares; silent below the floor; not evaluated when the money not placed could carry it over; an
// open-ended fund inside the months a load commonly runs stays redeemable within days (the false conclusion would lock it);
// an ELSS past its first lock-in is not placed (later units may be locked); and the reconciliation with the liquidity
// section's Open Ended and Close Ended lines, with each difference and its rule.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookLQ, LQ_NAMES as N, withPurchase } from '../../fixtures/stage3-books.ts';
import { addYears, beyondYears, cioE3, liquidityOf, reconcileLiquidity, type LiquidityData } from '../../../app/src/insights/stage3/liquidity.ts';
import { runTests } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { book } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';

const near = (a: number, b: number, msg?: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ''} ${a} against ${b}`);
const dataOf = (f: PortfolioFacts, input = {}): LiquidityData => { const r = liquidityOf(f, input); assert.ok('data' in r); return r.data; };
const bucketOf = (x: LiquidityData, id: string) => x.placements.find((p) => p.id === id)!;

describe('liquidity buckets: known answers', () => {
  test('book LQ: rupees and shares per bucket, the dates the locks and terms end, the unplaced with their reasons', () => {
    const x = dataOf(bookLQ());
    assert.deepEqual(x.buckets.map((b) => [b.bucket, b.cr, b.holdings]), [
      ['week', 10, 1], ['market', 3, 2], ['month', 4, 1], ['lock-running', 3, 1], ['to-date', 5, 2], ['no-stated-exit', 6, 2], ['not-placed', 3, 2],
    ]);
    near(x.buckets.find((b) => b.bucket === 'week')!.share, 10 / 34);
    assert.equal(bucketOf(x, `${N.elss}#1`).endsOn, '2028-06-10');
    assert.deepEqual(x.buckets.find((b) => b.bucket === 'to-date')!, { bucket: 'to-date', cr: 5, share: Math.round((5 / 34) * 1e9) / 1e9, holdings: 2, earliestEnd: '2029', latestEnd: '2033' });
    assert.match(bucketOf(x, `${N.cat3}#1`).rule, /Category III/);
    assert.match(bucketOf(x, `${N.sif}#1`).rule, /redemption frequency/);
    near(x.lockedCr, 9); near(x.lockedShare, 9 / 34); near(x.coverage, 31 / 34);
    assert.deepEqual(x.lockedIds.sort(), [`${N.aif}#1`, N.gsec, N.perp].sort());
  });
  test('book LQ (false conclusion): Parag Parikh, bought ten weeks before the review, is redeemable within a week; the load terms named as not on file', () => {
    const p = bucketOf(dataOf(bookLQ()), `${N.ppfas}#1`);
    assert.equal(p.bucket, 'week');
    assert.deepEqual(p.caveats, ['exit-load-not-on-file']);
    assert.equal(p.endsOn, null);
  });
  test('book LQ: CIO-E3 fires, 9 Cr (26.5%) with no stated exit or beyond three years; attention; high', () => {
    const [r] = runTests([cioE3()], bookLQ());
    assert.equal(r!.kind, 'fired');
    const f = (r as { findings: Array<{ affectedValueCr: number; severity: string; evidenceClass: string; figures: Record<string, unknown> }> }).findings[0]!;
    near(f.affectedValueCr, 9); assert.equal(f.severity, 'attention'); assert.equal(f.evidenceClass, 'high');
    near(f.figures.notPlacedCr as number, 3);
    assert.deepEqual((f.figures.caveats as Array<{ code: string; subjects: string[] }>).map((c) => [c.code, c.subjects.length]), [['exit-load-not-on-file', 1], ['liquidity-not-placed', 2], ['lock-in-lots-unseen', 1], ['pms-exit-load-not-on-file', 1]]);
  });
  test('book LQ-U: 16.7% locked, but the 3 Cr not placed could carry it over 20%: not evaluated, never silent', () => {
    const [r] = runTests([cioE3()], bookLQ(1));
    assert.equal(r!.kind, 'not-evaluated');
    assert.match(r!.kind === 'not-evaluated' ? r!.reason : '', /3 Cr is not placed/);
  });
  test('book LQ-S: 18.5% locked and nothing unplaced: silent', () => {
    const x = dataOf(bookLQ(1, false));
    near(x.lockedShare, 5 / 27);
    const [r] = runTests([cioE3()], bookLQ(1, false));
    assert.equal(r!.kind, 'silent');
  });
  test('an ELSS past the lock-in of its first purchase is not placed (later units may be locked); one with no date neither', () => {
    const f = withPurchase(withDetail(book([{ key: N.elss, cr: 2, cat: 'ELSS' }, { key: 'Aditya Birla SL ELSS Tax Saver Fund(G)', cr: 1, cat: 'ELSS' }]), {}), { [`${N.elss}#1`]: '2022-01-10' });
    const x = dataOf(f);
    assert.deepEqual(x.placements.map((p) => [p.id, p.bucket, p.caveats]), [
      [`${N.elss}#1`, 'not-placed', ['liquidity-not-placed', 'lock-in-lots-unseen']], ['Aditya Birla SL ELSS Tax Saver Fund(G)#1', 'not-placed', ['liquidity-not-placed']],
    ]);
  });
  test('the base file\'s Liquidity label wins where it says closed', () => {
    const x = dataOf(bookLQ(), { fileLabels: { [`${N.ppfas}#1`]: 'Close Ended' } });
    assert.equal(bucketOf(x, `${N.ppfas}#1`).bucket, 'no-stated-exit');
  });
  test('dates: the lock-in anniversary, 29 February, the N-year rule on a year alone', () => {
    assert.equal(addYears('2024-02-29', 3), '2027-02-28');
    assert.equal(addYears('2025-06-10', 3), '2028-06-10');
    assert.equal(beyondYears('2029', '2026-11-30', 3), false);
    assert.equal(beyondYears('2030', '2026-11-30', 3), true);
    assert.equal(beyondYears('2029-12-01', '2026-11-30', 3), true);
  });
  test('reconciliation with the liquidity section: the legacy rule\'s lines by bucket, and every holding in the other class with its rule', () => {
    const f = bookLQ();
    const x = dataOf(f);
    const ids = f.holdings.map((h) => h.id);
    const closed = [`${N.aif}#1`, `${N.cat3}#1`];
    const cr = (xs: string[]) => x.placements.filter((p) => xs.includes(p.id)).reduce((t, p) => t + p.cr, 0);
    const open = ids.filter((i) => !closed.includes(i));
    const r = reconcileLiquidity(x, [{ label: 'Open Ended', holdingIds: open, cr: cr(open) }, { label: 'Close Ended', holdingIds: closed, cr: cr(closed) }]);
    assert.deepEqual(r.lines.map((l) => [l.label, l.sectionCr, l.mineCr]), [['Open Ended', 27, 27], ['Close Ended', 7, 7]]);
    assert.deepEqual(r.differs.map((d) => [d.id, d.section, d.bucket]), [
      [N.gsec, 'Open Ended', 'to-date'], [N.ncd, 'Open Ended', 'to-date'], [`${N.cat3}#1`, 'Close Ended', 'not-placed'], [`${N.sif}#1`, 'Open Ended', 'not-placed'], [N.perp, 'Open Ended', 'no-stated-exit'],
    ]);
  });
});
