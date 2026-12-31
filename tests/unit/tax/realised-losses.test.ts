// covers: E-43 E-45 D-040 Q-52
// CR-0069: the losses of the year already realised (the capital gains report, after its own set-off) in the set-off of the holdings
// and of a plan (app/src/engine/tax/harvest.ts, realisedLosses). Every answer below is worked by hand in the comment above it. The rules: a
// short-term loss meets short- and long-term gains, the one taxed highest first; a long-term loss long-term gains only; the set-off
// comes before the yearly exemption; never across investors; only the same tax year. Synthetic records; money in rupees.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { rollupHoldings } from '../../../app/src/engine/tax/holdings-rollup.ts';
import { buildHarvests, type HarvestContext, type HarvestLocal, type RealisedLoss } from '../../../app/src/engine/tax/harvest.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { clientIdOf, makeLots, type PositionSpec } from '../../fixtures/make-tax-positions.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
const FY = 2026;
const A = 'Sample Client A', B = 'Sample Client B';
const loss = (client: string, lt: number, st: number, fy = FY): RealisedLoss => ({ clientId: clientIdOf(client), fy, lt, st });
/** Gains by client and class; `slab` for every client, null: not entered; the exemption unused. */
function run(specs: readonly PositionSpec[], realisedLosses?: readonly RealisedLoss[], slab: number | null = 30, used: Record<string, number> = {}) {
  const { lots, facts } = makeLots(specs);
  const who = [...new Set(specs.map((s) => s.client!))];
  const ctx: HarvestContext = {
    asOn: AS_ON,
    inputs: {
      personYear: slab === null ? [] : who.map((c) => ({ clientId: clientIdOf(c), personKey: clientIdOf(c) as string, personSource: null, fy: FY, slabPct: slab, surchargePct: null, regime: null, assesseeMark: null })),
      exemptionUsed: who.map((c) => ({ clientId: clientIdOf(c), fy: FY, amount: used[c] ?? 'unused-confirmed' })),
    },
    ...(realisedLosses === undefined ? {} : { realisedLosses }),
  };
  return buildHarvests(rollupHoldings(lots, facts), ctx);
}
const of = (r: ReturnType<typeof run>, client: string): HarvestLocal => r.clients.find((h) => h.clientId === clientIdOf(client))!;
const near = (a: number | null, b: number, what: string): void => assert.ok(a !== null && Math.abs(a - b) < 0.005, `${what}: ${a}, by hand ${b}`);
const fund = (client: string, lt?: number, st?: number, cls: PositionSpec['cls'] = 'equityMf'): PositionSpec =>
  ({ client, name: `Sample ${cls} ${lt ?? ''} ${st ?? ''}`, cls, cmv: 1_000_000, ...(lt === undefined ? {} : { lt }), ...(st === undefined ? {} : { st }) });

describe('CR-0069: the losses of the year already realised, by hand', () => {
  /** Long term 3,00,000 at 12.5% above the exemption of 1,25,000, short term 1,00,000 at 20%: 21,875 + 20,000 = 41,875. */
  const GAINS = [fund(A, 300_000), fund(A, undefined, 100_000)];

  test('without one: the tax as before', () => {
    const h = of(run(GAINS), A);
    near(h.figures.taxBefore, 41_875, 'before'); near(h.figures.taxAfter, 41_875, 'after');
    assert.equal('realisedLosses' in h, false);
  });

  test('a short-term loss meets the gain taxed highest first, then a long-term one', () => {
    // 1,50,000: 1,00,000 on the short-term gain (20%), 50,000 on the long-term one. Left 2,50,000 less 1,25,000 = 1,25,000 at 12.5% = 15,625
    const h = of(run(GAINS, [loss(A, 0, 150_000)]), A);
    near(h.figures.taxBefore, 15_625, 'before'); near(h.figures.taxAfter, 15_625, 'after'); near(h.figures.saving, 0, 'nothing is saved by selling: no holding is at a loss');
    assert.deepEqual(h.realisedLosses, { lt: 0, st: 150_000, usedLt: 0, usedSt: 150_000 });
    assert.equal(h.pools.find((p) => p.term === 'ST')!.left, 0);
    near(h.pools.find((p) => p.term === 'LT')!.left, 250_000, 'long term left');
  });

  test('a long-term loss meets long-term gains only', () => {
    // 1,50,000 on 3,00,000: left 1,50,000 less 1,25,000 = 25,000 at 12.5% = 3,125; the short-term gain keeps its 20,000: 23,125
    const h = of(run(GAINS, [loss(A, 150_000, 0)]), A);
    near(h.figures.taxAfter, 23_125, 'after'); near(h.pools.find((p) => p.term === 'ST')!.left, 100_000, 'short term untouched');
    // 5,00,000: the long-term gain is gone, 2,00,000 of the loss is left over, the short-term gain is still taxed
    const more = of(run(GAINS, [loss(A, 500_000, 0)]), A);
    near(more.figures.taxAfter, 20_000, 'after'); assert.deepEqual(more.realisedLosses, { lt: 500_000, st: 0, usedLt: 300_000, usedSt: 0 });
  });

  test('the set-off comes before the exemption: the loss lowers the gain, the exemption takes what is left', () => {
    // 2,00,000 less 1,00,000 = 1,00,000, all within the exemption: no tax, 1,00,000 of the exemption used and the whole loss
    const h = of(run([fund(A, 200_000)], [loss(A, 100_000, 0)]), A);
    near(h.figures.taxAfter, 0, 'after'); near(h.figures.exAfter, 100_000, 'exemption used'); assert.equal(h.realisedLosses!.usedLt, 100_000);
  });

  test('never across investors, and the family adds them up', () => {
    // A: short term 1,00,000 at 20% = 20,000, a long-term loss finds no long-term gain; B: 3,00,000 less 1,25,000 at 12.5% = 21,875
    const r = run([fund(A, undefined, 100_000), fund(B, 300_000)], [loss(A, 150_000, 0)]);
    near(of(r, A).figures.taxAfter, 20_000, 'A'); assert.equal(of(r, A).realisedLosses!.usedLt, 0);
    near(of(r, B).figures.taxAfter, 21_875, 'B'); assert.equal('realisedLosses' in of(r, B), false);
    near(r.family.figures.taxAfter, 41_875, 'family');
  });

  test('only the same tax year, and an entry of nothing is none', () => {
    const none = JSON.stringify(run(GAINS));
    for (const x of [[], [loss(A, 150_000, 80_000, FY - 1)], [loss(A, 150_000, 80_000, FY + 1)], [loss(A, 0, 0)], [loss(B, 1, 1)], [loss(A, Number.NaN, -5)]]) assert.equal(JSON.stringify(run(GAINS, x)), none);
  });

  test('beside a holding at a loss: the tax before is on what the realised loss leaves; the saving is the holding\'s own', () => {
    const book = [fund(A, 300_000), fund(A, -100_000)];
    // realised 50,000: before 3,00,000 - 50,000 - 1,25,000 = 1,25,000 at 12.5% = 15,625; after 25,000 at 12.5% = 3,125; saved 12,500, as without it
    const some = of(run(book, [loss(A, 50_000, 0)]), A);
    near(some.figures.taxBefore, 15_625, 'before'); near(some.figures.taxAfter, 3_125, 'after'); near(some.figures.saving, 12_500, 'saving');
    near(some.figures.ltUsed, 100_000, 'the holding\'s loss used'); assert.equal(some.realisedLosses!.usedLt, 50_000);
    // realised 1,25,000: before 3,00,000 - 1,25,000 - 1,25,000 = 50,000 at 12.5% = 6,250; after nil; saved 6,250, not 12,500
    const most = of(run(book, [loss(A, 125_000, 0)]), A);
    near(most.figures.taxBefore, 6_250, 'before'); near(most.figures.taxAfter, 0, 'after'); near(most.figures.saving, 6_250, 'saving');
  });

  test('a holding\'s long-term loss keeps the long-term gain that only it can meet', () => {
    // long term 1,00,000 at 12.5% without exemption, short term 1,00,000 at a slab rate of 5%; a holding at a long-term loss of 1,00,000 and
    // a realised short-term loss of 1,00,000. Together they take both gains whole; the realised one first and alone would take the
    // long-term gain (12.5% before 5%) and leave the holding's loss with nothing to meet.
    const h = of(run([fund(A, 100_000, undefined, 'global'), fund(A, undefined, 100_000, 'debtMf'), fund(A, -100_000)], [loss(A, 0, 100_000)], 5), A);
    assert.deepEqual(h.pools.map((p) => p.left), [0, 0]);
    near(h.figures.ltUsed, 100_000, 'the holding\'s loss used'); assert.equal(h.realisedLosses!.usedSt, 100_000);
  });

  test('no slab rate: the tax before is a dash too where the realised loss would go another way at another rate', () => {
    // a realised short-term loss of 50,000 meets the 12.5% gain at a slab rate of 0%, the slab gain at 30%
    const h = of(run([fund(A, 100_000, undefined, 'global'), fund(A, undefined, 100_000, 'debtMf')], [loss(A, 0, 50_000)], null), A);
    assert.equal(h.figures.taxBefore, null); assert.equal(h.taxBefore.kind, 'missing'); assert.equal(h.figures.taxAfter, null); assert.equal(h.figures.saving, null);
  });

  test('the tax after is the same whether a loss was realised earlier in the year or is booked now', () => {
    // a loss of either term given as a holding of its own, or as already realised: 200 books of invented numbers
    let seed = 7;
    const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let i = 0; i < 200; i++) {
      const book = [fund(A, next(400_000)), fund(A, undefined, next(300_000)), fund(A, next(200_000), undefined, 'global'), fund(A, undefined, next(200_000), 'debtMf'), fund(A, -next(150_000))];
      const lt = next(250_000), st = next(250_000), slab = [0, 5, 20, 30][next(4)]!, used = { [A]: next(125_000) };
      const booked = of(run([...book, fund(A, -lt), fund(A, undefined, -st)], undefined, slab, used), A), already = of(run(book, [loss(A, lt, st)], slab, used), A);
      near(already.figures.taxAfter, booked.figures.taxAfter!, `tax after, book ${i}`);
      assert.ok(already.figures.taxBefore! >= already.figures.taxAfter! - 0.005 && already.figures.taxBefore! <= booked.figures.taxBefore! + 0.005, `book ${i}`);
    }
  });
});
