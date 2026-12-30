// covers: CR-0076 U-17 E-51
// CR-0076 (D494): the IPS rows of the new dashboard where an arbitrage fund is held, by hand on the invented book of
// tests/helpers/arbitrage-world.ts (10 Crore, the arbitrage fund 2). The rows that quote the make-up of the equity and the debt
// analytics follow the fund's two parts, so that slide C-12 and slide C-15 give one large-cap share; the allocation rows and the cash row
// are the owner's rulings of 22 Dec 2026 and do not move; a line of cash is never the largest sector or stock.
//
//                        as held                     by the parts
//   Large Cap            4.36 / 5.8 = 75.17%         3.4 / 5.9  = 57.63%
//   Mid Cap              1.14 / 5.8 = 19.66%         0.9 / 5.9  = 15.25%
//   Small Cap            0.30 / 5.8 =  5.17%         0.3 / 5.9  =  5.08%
//   the largest sector   Bank 3.3 / 5.8 = 56.90%     Bank 2.7 / 5.9 = 45.76%
//   the largest stock    HDFC Bank (1.59 + 0.6) / 5.8 = 37.76%    1.59 / 5.9 = 26.95%
//   SOV                  0.4 / 5.4 =  7.41%          0.4 / 4.1 =  9.76%
//   AAA/A1+ and cash     (1.8 + 0.4 + 0.3 + 1.3) / 5.4 = 70.37%   (1.8 + 0.4 + 0.3) / 4.1 = 60.98%
//   AA+                  0.9 / 5.4 = 16.67%          0.9 / 4.1 = 21.95%
//   the largest issuer   Omega Finance 1.8 / 5.4 = 33.33%         1.8 / 4.1 = 43.90%
//   Equity, Debt         4.6 / 10 = 46.00%, 5.4 / 10 = 54.00%: the fund whole on Debt, both ways
//   Cash and equivalents (0.3 + 0.52) / 10 = 8.20% both ways: Delta's cash 0.3, and Theta's 65 of 100 on the 0.8 that its shares leave

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IPS_PROFILES, IPS_ROWS, ipsActuals, type IpsActual, type IpsInput, type IpsKey } from '../../../app/src/engine/ips.ts';
import { ipsActualsOf } from '../../../app/src/engine/ips-arbitrage.ts';
import { computeTotals } from '../../../app/src/engine/aggregate/totals.ts';
import { computeAssetAllocation, computeLiquidity } from '../../../app/src/engine/aggregate/allocation.ts';
import { buildIpsVM, IPS_ARBITRAGE_PARTS, ipsVMOf } from '../../../app/src/views/ips-vm.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, QUEBEC, SIERRA, THETA } from '../../helpers/arbitrage-world.ts';

function inputOf(book: Parameters<typeof arbRun>[0]): IpsInput {
  const { review, result, family } = arbRun(book);
  const totals = computeTotals(review.holdings);
  return { holdings: review.holdings, totals, assets: computeAssetAllocation(review.holdings, totals), liquidity: computeLiquidity(review.holdings, totals), family,
    lookthroughs: new Map(result.holdings.map((x) => [x.holdingId, x])), cost: null };
}
const pct = (a: Record<IpsKey, IpsActual>, k: IpsKey): string => (a[k].v === null ? 'none' : `${(a[k].v! * 100).toFixed(2)}%`);
const FOLLOW: IpsKey[] = ['lgCap', 'mdCap', 'smCap', 'snSector', 'snStock', 'rtSOV', 'rtAAA', 'rtAAp', 'snIssuer'];

describe('CR-0076: the IPS rows of a book with an arbitrage fund', () => {
  const inp = inputOf(BOOK);
  const now = ipsActualsOf(inp);
  const held = ipsActuals({ ...inp, family: { ...inp.family!, ...inp.family!.arbitrage!.asHeld! } });

  test('the rows that quote the two analytics follow the parts of the fund', () => {
    assert.deepEqual(FOLLOW.map((k) => [k, pct(held, k), pct(now, k)]), [
      ['lgCap', '75.17%', '57.63%'], ['mdCap', '19.66%', '15.25%'], ['smCap', '5.17%', '5.08%'], ['snSector', '56.90%', '45.76%'], ['snStock', '37.76%', '26.95%'],
      ['rtSOV', '7.41%', '9.76%'], ['rtAAA', '70.37%', '60.98%'], ['rtAAp', '16.67%', '21.95%'], ['snIssuer', '33.33%', '43.90%'],
    ]);
    /* the same share as the equity analytics print, to the last digit */
    const caps = inp.family!.equity.marketCap.lines;
    assert.deepEqual(['lgCap', 'mdCap', 'smCap'].map((k) => now[k as IpsKey].v), caps.slice(0, 3).map((l) => (l.pct.kind === 'value' ? l.pct.v / 100 : null)));
  });
  test('every other row is the row as held: the whole fund on Debt, and the cash row', () => {
    for (const r of IPS_ROWS) if (!FOLLOW.includes(r[4])) assert.deepEqual(now[r[4]], held[r[4]], r[4]);
    assert.deepEqual([pct(now, 'effEq'), pct(now, 'effDebt'), pct(now, 'cashEq')], ['46.00%', '54.00%', '8.20%']);
    /* read on the new blocks alone the cash row would lose the fund's own cash, which is on no row of them */
    assert.notEqual(pct(ipsActuals(inp), 'cashEq'), '8.20%');
  });
  test('the page and slide C-12 print those rows, and one verdict of the book moves: Large Cap on the Conservative profile', () => {
    const at = (a: Record<IpsKey, IpsActual>, p: number) => buildIpsVM(a, p, 'regular').rows;
    const moved = IPS_PROFILES.flatMap((name, p) => {
      const was = at(held, p), is = at(now, p);
      return is.flatMap((r, i) => (was[i]!.state === r.state ? [] : [[name, r.key, was[i]!.status, r.status]]));
    });
    assert.deepEqual(moved, [['Conservative', 'lgCap', 'Within', '-12.37%']]);
  });
  test('the page says that the caps count the fund\'s shares and cash as cash, beside the sentence that it is debt for the allocation; no fund split, no line', () => {
    const vmOf = (book: Parameters<typeof arbRun>[0]) => {
      const { result } = arbRun(book), i = inputOf(book);
      return ipsVMOf({ review: { holdings: i.holdings, totals: i.totals, assets: i.assets, liquidity: i.liquidity }, lookthrough: result, choice: { plan: 'regular', distributor: null, overrides: {} }, erTable: null, profile: 1 });
    };
    const vm = vmOf(BOOK);
    assert.deepEqual([vm.arbitrage, vm.arbitrageParts], ['Arbitrage funds counted as debt for these rows: Rs 2.00 Cr (20.00% of the portfolio).', IPS_ARBITRAGE_PARTS]);
    assert.equal(IPS_ARBITRAGE_PARTS, 'In the market caps, sectors and stocks the shares and cash of arbitrage funds count as cash.');
    for (const book of [BOOK_WITHOUT, [arbRow(QUEBEC, 1), arbRow(SIERRA, 1)]]) assert.ok(!('arbitrageParts' in vmOf(book)));
  });
  test('a book whose equity analytics are mostly cash: the largest sector and stock are still a sector and a company', () => {
    /* Quebec 1 and Theta 9: 1 of shares beside 5.85 of cash. Bank 0.6 and HDFC Bank 0.5 of 6.85 */
    const a = ipsActualsOf(inputOf([arbRow(QUEBEC, 1), arbRow(THETA, 9)]));
    assert.deepEqual([pct(a, 'snSector'), pct(a, 'snStock'), pct(a, 'lgCap')], ['8.76%', '7.30%', '14.60%']);
  });
  test('no arbitrage fund, or none that can be split: engine/ips.ts as it is', () => {
    for (const book of [BOOK_WITHOUT, [arbRow(QUEBEC, 1), arbRow(SIERRA, 1)]]) {
      const x = inputOf(book);
      assert.deepEqual(ipsActualsOf(x), ipsActuals(x));
    }
    assert.deepEqual(ipsActualsOf({ ...inp, family: null }), ipsActuals({ ...inp, family: null }));
  });
});
