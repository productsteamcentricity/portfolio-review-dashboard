// covers: CR-0076 U-17 E-51
// CR-0076 (D494, D528): the IPS rows of the new dashboard where an arbitrage fund is held, by hand on the invented book of
// tests/helpers/arbitrage-world.ts (10 Crore, the arbitrage fund 2). The five rows on a size, a sector or a stock are measured on the
// shares alone, without the cash of the fund: the share Equity Analytics prints / (100 less that cash), which is the share of the same
// book without the fund. The rows on the ratings and the largest issuer follow the fund's debt part; the allocation rows and the cash
// row are the owner's rulings of 22 Dec 2026 and do not move.
//
//                        as held                     printed here
//   Large Cap            4.36 / 5.8 = 75.17%         3.4 / 4.6  = 73.91%
//   Mid Cap              1.14 / 5.8 = 19.66%         0.9 / 4.6  = 19.57%
//   Small Cap            0.30 / 5.8 =  5.17%         0.3 / 4.6  =  6.52%
//   the largest sector   Bank 3.3 / 5.8 = 56.90%     Bank 2.7 / 4.6 = 58.70%
//   the largest stock    HDFC Bank (1.59 + 0.6) / 5.8 = 37.76%    1.59 / 4.6 = 34.57%
//   SOV                  0.4 / 5.4 =  7.41%          0.4 / 4.1 =  9.76%
//   AAA/A1+ and cash     (1.8 + 0.4 + 0.3 + 1.3) / 5.4 = 70.37%   (1.8 + 0.4 + 0.3) / 4.1 = 60.98%
//   AA+                  0.9 / 5.4 = 16.67%          0.9 / 4.1 = 21.95%
//   the largest issuer   Omega Finance 1.8 / 5.4 = 33.33%         1.8 / 4.1 = 43.90%
//   Equity, Debt         4.6 / 10 = 46.00%, 5.4 / 10 = 54.00%: the fund whole on Debt, both ways
//   Cash and equivalents (0.3 + 0.52) / 10 = 8.20% both ways: Delta's cash 0.3, and Theta's 65 of 100 on the 0.8 that its shares leave

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IPS_PROFILES, IPS_ROWS, ipsActuals, type IpsActual, type IpsInput, type IpsKey } from '../../../app/src/engine/ips.ts';
import { IPS_SHARES_ROWS, ipsActualsOf } from '../../../app/src/engine/ips-arbitrage.ts';
import { computeTotals } from '../../../app/src/engine/aggregate/totals.ts';
import { computeAssetAllocation, computeLiquidity } from '../../../app/src/engine/aggregate/allocation.ts';
import { buildIpsVM, IPS_ARBITRAGE_PARTS, ipsVMOf } from '../../../app/src/views/ips-vm.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, DELTA, HOTEL, MIKE, OMEGA, PAPA, QUEBEC, SIERRA, THETA, ZULU } from '../../helpers/arbitrage-world.ts';

type Book = Parameters<typeof arbRun>[0];
function inputOf(book: Book): IpsInput {
  const { review, result, family } = arbRun(book);
  const totals = computeTotals(review.holdings);
  return { holdings: review.holdings, totals, assets: computeAssetAllocation(review.holdings, totals), liquidity: computeLiquidity(review.holdings, totals), family,
    lookthroughs: new Map(result.holdings.map((x) => [x.holdingId, x])), cost: null };
}
const vmOf = (book: Book, profile = 1) => {
  const { result } = arbRun(book), i = inputOf(book);
  return ipsVMOf({ review: { holdings: i.holdings, totals: i.totals, assets: i.assets, liquidity: i.liquidity }, lookthrough: result, choice: { plan: 'regular', distributor: null, overrides: {} }, erTable: null, profile });
};
const pct = (a: Record<IpsKey, IpsActual>, k: IpsKey): string => (a[k].v === null ? 'none' : `${(a[k].v! * 100).toFixed(2)}%`);
const FOLLOW: IpsKey[] = [...IPS_SHARES_ROWS, 'rtSOV', 'rtAAA', 'rtAAp', 'snIssuer'];

describe('CR-0076: the IPS rows of a book with an arbitrage fund', () => {
  const inp = inputOf(BOOK);
  const now = ipsActualsOf(inp);
  const held = ipsActuals({ ...inp, family: { ...inp.family!, ...inp.family!.arbitrage!.asHeld! } });

  test('the sizes, the largest sector and the largest stock are shares of the shares alone; the ratings and the issuer follow the debt part', () => {
    assert.deepEqual(FOLLOW.map((k) => [k, pct(held, k), pct(now, k)]), [
      ['lgCap', '75.17%', '73.91%'], ['mdCap', '19.66%', '19.57%'], ['smCap', '5.17%', '6.52%'], ['snSector', '56.90%', '58.70%'], ['snStock', '37.76%', '34.57%'],
      ['rtSOV', '7.41%', '9.76%'], ['rtAAA', '70.37%', '60.98%'], ['rtAAp', '16.67%', '21.95%'], ['snIssuer', '33.33%', '43.90%'],
    ]);
    /* the share the equity analytics print / (100 less the cash they print) */
    const caps = inp.family!.equity.marketCap.lines, pctOf = (i: number): number => { const v = caps[i]!.pct; assert.ok(v.kind === 'value'); return v.v; };
    assert.equal(caps.at(-1)!.label, 'Cash & Equivalents');
    (['lgCap', 'mdCap', 'smCap'] as const).forEach((k, i) => assert.ok(Math.abs(now[k].v! - pctOf(i) / (100 - pctOf(3))) < 1e-9, k));
  });
  test('every other row is the row as held: the whole fund on Debt, and the cash row', () => {
    for (const r of IPS_ROWS) if (!FOLLOW.includes(r[4])) assert.deepEqual(now[r[4]], held[r[4]], r[4]);
    assert.deepEqual([pct(now, 'effEq'), pct(now, 'effDebt'), pct(now, 'cashEq')], ['46.00%', '54.00%', '8.20%']);
    /* read on the new blocks alone the cash row would lose the fund's own cash, which is on no row of them */
    assert.notEqual(pct(ipsActuals(inp), 'cashEq'), '8.20%');
  });
  test('no verdict of this book moves on any profile', () => {
    const at = (a: Record<IpsKey, IpsActual>, p: number) => buildIpsVM(a, p, 'regular').rows;
    const moved = IPS_PROFILES.flatMap((name, p) => {
      const was = at(held, p), is = at(now, p);
      return is.flatMap((r, i) => (was[i]!.state === r.state ? [] : [[name, r.key, was[i]!.status, r.status]]));
    });
    assert.deepEqual(moved, []);
  });
  test('the five rows are the rows of the same book without the arbitrage fund, whatever its size: the cash moves no size and no verdict', () => {
    const others: Book[] = [BOOK_WITHOUT, [arbRow(MIKE, 4), arbRow(DELTA, 2)], [arbRow(QUEBEC, 1)], [arbRow(HOTEL, 3), arbRow(PAPA, 1)]];
    for (const own of others) {
      const alone = ipsActualsOf(inputOf(own));
      for (const add of [[arbRow(THETA, 1)], [arbRow(THETA, 40)], [arbRow(ZULU, 9), arbRow(CHI, 2)], [arbRow(THETA, 2), arbRow(OMEGA, 1)]]) {
        const all = ipsActualsOf(inputOf([...own, ...add]));
        for (const k of IPS_SHARES_ROWS) assert.ok(all[k].v !== null && Math.abs(all[k].v! - alone[k].v!) < 1e-9, `${k}: ${all[k].v}, alone ${alone[k].v}`);
      }
    }
  });
});

describe('CR-0076 (D528): a limit is read on the shares held', () => {
  const row = (book: Book, profile: string, key: IpsKey): string => {
    const r = vmOf(book, IPS_PROFILES.indexOf(profile as never)).rows.find((x) => x.key === key)!;
    return `${r.band} ${r.actual} ${r.status}`;
  };
  test('mid caps are 66% of the shares, 36 points above a limit of 30%: with the cash in the base it read 38.12%', () => {
    /* Mike 4: 2.64 of mid caps; the cash of 4.5 of Theta is 2.925, and 2.64 / 6.925 = 38.12% */
    const book = [arbRow(MIKE, 4), arbRow(THETA, 4.5), arbRow(DELTA, 1.5)];
    assert.deepEqual([row(book, 'Balanced', 'mdCap'), row(book, 'Balanced', 'lgCap'), row(book, 'Balanced', 'smCap')],
      ['0-30% 66.00% +36.00%', '50-100% 12.00% -38.00%', '0-20% 22.00% +2.00%']);
  });
  test('a large-cap fund of 5% beside 90% of arbitrage funds is all large caps, inside 70-100%: with the cash in the base it read 6.45%', () => {
    /* 0.5 of Quebec; the cash of Theta 5 is 3.25 and Zulu 4 is all cash: 0.5 / 7.75 */
    const book = [arbRow(QUEBEC, 0.5), arbRow(THETA, 5), arbRow(ZULU, 4), arbRow(DELTA, 0.5)];
    assert.deepEqual([row(book, 'Conservative', 'lgCap'), row(book, 'Conservative', 'snSector'), row(book, 'Conservative', 'snStock')],
      ['70-100% 100.00% Within', '0-35% 60.00% +25.00%', '0-10% 50.00% +40.00%']);
  });
  test('beside debt funds only: no figure and the reason, never 0.00% and never a distance, on every profile', () => {
    const WHY = 'the only shares of the portfolio are those of arbitrage funds, which are counted as cash';
    for (const p of IPS_PROFILES.keys()) {
      const vm = vmOf([arbRow(DELTA, 3), arbRow(THETA, 2)], p);
      assert.deepEqual(vm.rows.filter((r) => IPS_SHARES_ROWS.includes(r.key)).map((r) => [r.key, r.actual, r.status, r.state, r.why]),
        IPS_SHARES_ROWS.map((k) => [k, '—', '—', 'none', WHY]));
      assert.equal(vm.arbitrageParts, `${IPS_ARBITRAGE_PARTS} T${WHY.slice(1)}.`);
      assert.equal(vm.notes.filter((n) => n.endsWith(`: not computed (${WHY}).`)).length, 5);
      assert.equal(vm.rows.find((r) => r.key === 'effEq')!.actual, '0.00%', 'the allocation row is a figure: the whole fund is on Debt');
    }
  });
  test('beside a fund with no record: the reason says that the others are not looked through', () => {
    const vm = vmOf([arbRow(THETA, 2), arbRow('Nobody Knows Fund-Reg(G)', 1)]);
    assert.equal(vm.rows.find((r) => r.key === 'lgCap')!.why, 'the only shares of the portfolio that are looked through are those of arbitrage funds, which are counted as cash');
  });
});

describe('CR-0076: the sentence under the table', () => {
  test('says what these rows are measured on, beside the sentence that the fund is debt for the allocation; no fund split, no line', () => {
    const vm = vmOf(BOOK);
    assert.deepEqual([vm.arbitrage, vm.arbitrageParts], ['Arbitrage funds counted as debt for these rows: Rs 2.00 Cr (20.00% of the portfolio).', IPS_ARBITRAGE_PARTS]);
    assert.equal(IPS_ARBITRAGE_PARTS, 'Market caps, sectors and stocks are measured here on the shares alone, without the cash of arbitrage funds.');
    for (const book of [BOOK_WITHOUT, [arbRow(QUEBEC, 1), arbRow(SIERRA, 1)]]) assert.ok(!('arbitrageParts' in vmOf(book)));
  });
  test('no arbitrage fund, or none that can be split: engine/ips.ts as it is', () => {
    for (const book of [BOOK_WITHOUT, [arbRow(QUEBEC, 1), arbRow(SIERRA, 1)]]) {
      const x = inputOf(book);
      assert.deepEqual(ipsActualsOf(x), ipsActuals(x));
    }
    const inp = inputOf(BOOK);
    assert.deepEqual(ipsActualsOf({ ...inp, family: null }), ipsActuals({ ...inp, family: null }));
  });
});
