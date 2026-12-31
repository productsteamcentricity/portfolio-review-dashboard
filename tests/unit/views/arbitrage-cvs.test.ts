// covers: CR-0076 D517 U-29 E-62 OD-30
// CR-0076 (the owner, 30 Dec 2026: an arbitrage fund's "net equity becomes 0"): on Current vs Sample Portfolio all of an arbitrage fund counts as
// debt, as on the IPS rows of the same deck. OD-30 (a) of 19 Oct 2026, the shares a hybrid fund holds before hedges, stays for every other
// hybrid. By hand on the invented book of tests/helpers/arbitrage-world.ts (10 Crore, the arbitrage fund 2 of it, 60% of it in shares); the
// house returns are 14% for equity funds and 6.75% for debt funds.
//
//                 as held                              by the rule
//   equity        3 + 1 + 0.6 + 1.2 = 5.8, 58%         3 + 1 + 0.6 = 4.6, 46%
//   debt          3 + 0.4 + 0.8 = 4.2, 42%             3 + 0.4 + 2 = 5.4, 54%
//   return        8.12 + 2.835 = 10.955%               6.44 + 3.645 = 10.085%
//   a plan that puts half of Papa, 1.5, into the fund: equity 3.1, 31%; debt 6.9, 69%; return 4.34 + 4.6575 = 8.9975%

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildCvsVM, CVS, NO_CVS, type CvsVM } from '../../../app/src/views/cvs-vm.ts';
import { ipsActualsOf } from '../../../app/src/engine/ips-arbitrage.ts';
import { computeTotals } from '../../../app/src/engine/aggregate/totals.ts';
import { computeAssetAllocation, computeLiquidity } from '../../../app/src/engine/aggregate/allocation.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, HOTEL, KILO, OMEGA, PAPA, SIERRA, THETA } from '../../helpers/arbitrage-world.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { REPO } from '../../helpers/sheetjs.ts';

type Book = Parameters<typeof arbRun>[0];
type Present = Extract<CvsVM, { present: true }>;
const LINE = 'Arbitrage funds count as debt here: their shares are fully hedged.';

/** The view-model of a book, and of the book a plan turns it into; `lookedThrough` false: no look-through of any holding. */
function vmOf(book: Book, then: Book | null = null, lookedThrough = true): Present {
  const now = arbRun(book), after = then ? arbRun(then) : null;
  const lts = new Map([...now.result.holdings, ...(after?.result.holdings ?? [])].map((x) => [x.holdingId, x]));
  const vm = buildCvsVM({ holdings: now.review.holdings, after: after ? after.review.holdings : null, planRefused: false,
    ltOf: (h) => (lookedThrough ? lts.get(h.id) ?? null : null), family: 'Synthetic Family', asOnText: null, state: NO_CVS });
  if (!vm.present) throw new Error(vm.reason);
  return vm;
}
/** Debt, equity and the share not split, percent of the portfolio, and the expected return of the whole: Current, then Sample. */
const read = (vm: Present) => [
  [vm.groups[0]!.currAlloc, vm.groups[1]!.currAlloc, vm.unalloc?.caText ?? null, vm.totals.currRet === null ? null : Number((vm.totals.currRet * 100).toFixed(6))],
  [vm.groups[0]!.propAlloc, vm.groups[1]!.propAlloc, vm.unalloc?.paText ?? null, vm.totals.propRet === null ? null : Number((vm.totals.propRet * 100).toFixed(6))],
];

describe('CR-0076: Current vs Sample Portfolio counts an arbitrage fund as debt', () => {
  test('the book by hand: 46% of equity and 54% of debt, 10.085% in all; the values and the inflation follow; the other hybrid is split', () => {
    const vm = vmOf(BOOK);
    assert.deepEqual(read(vm), [['54.00%', '46.00%', null, 10.085], ['54.00%', '46.00%', null, 10.085]]);
    /* 10 x 1.10085 ^ 3 = 13.34; 1.10085 / 1.065 - 1 = 3.37% */
    assert.deepEqual([vm.comp.years[0]!.cn, vm.comp.cadj], ['₹ 13.3 Cr', '3.37%']);
    assert.deepEqual(vm.groups[0]!.rows.map((r) => r.cells[0]!.text), ['54.00', '0.00', '0.00', '0.00', '0.00', '0.00', '0.00'], 'the row of its product, Debt mutual funds');
    assert.deepEqual([vm.arbitrageAsDebt, vm.hybridSplit], [LINE, true]);
  });

  test('the Sample column after a plan that puts equity into the fund', () => {
    const then = BOOK.map((r) => (r.name === PAPA ? { ...r, mv: 1.5e7 } : r.name === THETA ? { ...r, mv: 3.5e7 } : r));
    assert.deepEqual(read(vmOf(BOOK, then)), [['54.00%', '46.00%', null, 10.085], ['69.00%', '31.00%', null, 8.9975]]);
    /* a plan that brings the first arbitrage fund: the line is there for the Sample column alone */
    const vm = vmOf(BOOK_WITHOUT, [...BOOK_WITHOUT.map((r) => (r.name === PAPA ? { ...r, mv: 1e7 } : r)), arbRow(THETA, 2)]);
    assert.deepEqual([vm.groups[0]!.currAlloc, vm.groups[0]!.propAlloc, vm.arbitrageAsDebt], ['42.50%', '67.50%', LINE]);
  });

  test('a book of arbitrage funds alone is debt, 0% of equity: also a fund whose record cannot be split and one without a record', () => {
    const vm = vmOf([arbRow(THETA, 2), arbRow(CHI, 1), arbRow(SIERRA, 1), arbRow(OMEGA, 1)]);
    assert.deepEqual(read(vm), [['100.00%', '0.00%', null, 6.75], ['100.00%', '0.00%', null, 6.75]]);
    assert.deepEqual([vm.arbitrageAsDebt, vm.hybridSplit, vm.note, vm.exportWarning], [LINE, undefined, null, '']);
  });

  test('which funds: by the category or by the name, whatever class the base file gives; no fund of funds; without a look-through too', () => {
    const debtOf = (over: Parameters<typeof arbRow>[2], name = THETA): Array<string | undefined> => { const vm = vmOf([...BOOK_WITHOUT, arbRow(name, 2, over)]); return [vm.groups[0]!.currAlloc, vm.groups[1]!.currAlloc, vm.unalloc?.caText, vm.arbitrageAsDebt]; };
    for (const over of [{}, { asset: 'Equity' }, { asset: 'Debt' }, { cat: 'Hybrid Scheme' }]) assert.deepEqual(debtOf(over), ['54.00%', '46.00%', undefined, LINE], JSON.stringify(over));
    assert.deepEqual(debtOf({}, KILO), ['34.00%', '46.00%', '20.00%', undefined], 'a fund of funds is not looked through: Unallocated, as before');
    /* one that is no mutual fund is in the Debt row of its product */
    const aif = vmOf([...BOOK_WITHOUT, arbRow('Rho Arbitrage Trust', 2, { asset: 'Equity', product: 'AIF', cat: 'Category III Arbitrage' })]);
    assert.deepEqual(aif.groups[0]!.rows.map((r) => r.cells[0]!.text), ['34.00', '0.00', '20.00', '0.00', '0.00', '0.00', '0.00']);
    const none = vmOf(BOOK, null, false);
    assert.deepEqual([none.groups[0]!.currAlloc, none.groups[1]!.currAlloc, none.unalloc!.caText, none.arbitrageAsDebt], ['50.00%', '40.00%', '10.00%', LINE]);
    assert.ok(none.note!.includes(HOTEL) && !none.note!.includes(THETA), 'only the other hybrid is Unallocated');
    const fof = vmOf([...BOOK_WITHOUT, arbRow(KILO, 2)], null, false);
    assert.deepEqual([fof.unalloc!.caText, fof.arbitrageAsDebt], ['30.00%', undefined], 'nor is a fund of funds one without a look-through: it and Hotel, 3 of 10');
  });

  test('a book without an arbitrage fund: the same figures as before, and no line', () => {
    const vm = vmOf(BOOK_WITHOUT);
    assert.deepEqual(read(vm)[0], ['42.50%', '57.50%', null, 10.91875]);
    assert.ok(!('arbitrageAsDebt' in vm));
  });

  test('one deck, one share of equity: the same as the equity row of the IPS table', () => {
    for (const book of [BOOK, BOOK_WITHOUT, [arbRow(THETA, 1)]]) {
      const { review, result, family } = arbRun(book), totals = computeTotals(review.holdings);
      const ips = ipsActualsOf({ holdings: review.holdings, totals, assets: computeAssetAllocation(review.holdings, totals), liquidity: computeLiquidity(review.holdings, totals), family,
        lookthroughs: new Map(result.holdings.map((x) => [x.holdingId, x])), cost: null });
      assert.equal(vmOf(book).groups[1]!.currAlloc, `${(ips.effEq.v! * 100).toFixed(2)}%`);
      assert.equal(vmOf(book).groups[0]!.currAlloc, `${(ips.effDebt.v! * 100).toFixed(2)}%`);
    }
  });

  test('the tab prints the line once, under what the columns are, and only where an arbitrage fund is held', async () => {
    const { CvsBlock } = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's6-cvs.tsx'))) as { CvsBlock: (p: { vm: CvsVM; fns: { onEdit: () => void } }) => unknown };
    const page = (book: Book) => render(CvsBlock({ vm: vmOf(book), fns: { onEdit: () => {} } }));
    const held = page(BOOK), without = page(BOOK_WITHOUT);
    assert.equal(held.byId.get('cvs-arbitrage'), LINE);
    assert.equal(held.text.split('Arbitrage funds').length, 2);
    assert.equal(without.byId.get('cvs-arbitrage'), undefined);
    assert.ok(!/arbitrage/i.test(without.text));
    assert.equal(CVS.arbitrageAsDebt, LINE);
  });
});
