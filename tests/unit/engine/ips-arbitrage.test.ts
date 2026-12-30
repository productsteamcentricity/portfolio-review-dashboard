// covers: U-17 E-51 OD-13 KI-066 KI-541 CR-0027 CR-0076
// CR-0027 round 4, the owner's rulings of 22 Dec 2026 (both dashboards): "Count as debt" (an arbitrage fund's hedged equity is
// on the Debt row), "Whole fund as debt" (an arbitrage fund whose portfolio data states no hedged share counts whole on Debt,
// the amount stated under the IPS table and on the slide), "Arbitrage funds only" (every other hybrid fund unchanged).
// An arbitrage fund: its category (the base file's column, the field both pages' look-through routing reads) names arbitrage,
// it is no fund of funds, in the Equity, Debt or Hybrid class (engine/ips.ts isArbitrageFund; the page's getIPSData the same).
// The new dashboard reads a stated hedge from the vendor's short futures legs and sold options (data/refdata/vendor-rows,
// lookthrough/hybrid.ts); the current page's data carries no legs, so every arbitrage fund counts whole there (KI-541).
// The cash row is not changed by the rule (round 3's measures: an arbitrage fund's equity counted on Debt is not cash).
// CR-0076 (D494): the new dashboard's rows are read as it reads them (engine/ips-arbitrage.ts ipsActualsOf). In its equity and debt
// analytics an arbitrage fund counts by its two parts; none of the figures below moves by that, the cash row included.
// Known answers by hand, crore, from HYBRID_ANALYTICS weights (equity / debt) and HYBRID_NEGATIVE_ROWS legs:
//
// H2 (round 3's arbitrage book): ABSL Large Cap 4.0 (Equity), 360 ONE Liquid 3.0 (Debt), Axis Arbitrage 2.0 (66.5124 / 100.1033;
//   legs -66.6157, larger than its shares: all its equity hedged, nothing left on Equity), ABSL Arbitrage 1.0 (64.1297 / 37.3828;
//   no legs: whole fund), Axis Equity Savings 1.0 (68.916 / 66.0861; legs -34.99802: a hedging hybrid, NOT an arbitrage fund,
//   unchanged: 68.916% on Equity and its debt sleeve capped at 31.084%); total 11.0.
//   Round 3: Equity (4.0 + 1.330248 + 0.641297 + 0.68916) / 11 = 60.55%, Debt (3.0 + 0.669752 + 0.358703 + 0.31084) / 11 = 39.45%.
//   Round 4, both pages: Equity (4.0 + 0.68916) / 11 = 4.68916 / 11 = 42.63%; Debt (3.0 + 2.0 + 1.0 + 0.31084) / 11 = 6.31084 / 11
//   = 57.37%; the four rows 100.00%. "Arbitrage funds counted as debt for these rows: Rs 3.00 Cr (27.27% of the portfolio)."
//   The live profile bands (current page): Conservative Equity 0-20% (+40.55 pts -> +22.63 pts, the rest is the large cap fund),
//   Balanced Equity 40-60% (+0.55 pt -> Within), Balanced Debt 40-60% (-0.55 pt -> Within).
// H5 (a conservative book, new here): 360 ONE Liquid 3.0 (Debt); Motilal Oswal Arbitrage 2.0 (Hybrid; 65.8991 / 99.8971, legs
//   -65.7962: unhedged 65.8991 - 65.7962 = 0.1029% stated); Kotak Arbitrage 1.0 (Hybrid; 67.6761 / 32.3239, no legs: whole);
//   Edelweiss Arbitrage 0.5 (filed as Equity; no legs: whole, out of the Equity class); Axis Balanced Advantage 1.0 (Hybrid;
//   77.1196 / 32.2385, legs -9.355342: unchanged, 77.1196% on Equity, its debt capped at 22.8804%); ICICI Pru Nifty 50 Index 1.0
//   (Equity, unchanged); "Sample Income Plus Arbitrage FoF" 0.5 (Hybrid, category "FoF Income plus Arbitrage": a fund of funds,
//   not an arbitrage fund; no split on file, on no row as before); total 9.0.
//   Round 3: Equity (0.5 + 1.0 + 2 x 0.658991 + 0.676761 + 0.771196) / 9 = 4.265939 / 9 = 47.40%; Debt (3.0 + 2 x 0.341009 +
//   0.323239 + 0.228804) / 9 = 4.234061 / 9 = 47.05%; unsplit 0.5 / 9 = 5.56%.
//   Round 4, new dashboard: Equity (1.0 + 0.771196 + 2 x 0.001029) / 9 = 1.773254 / 9 = 19.70%; Debt (3.0 + 2 x 0.998971 + 1.0 +
//   0.5 + 0.228804) / 9 = 6.726746 / 9 = 74.74%; arbitrage on Debt 1.997942 + 1.0 + 0.5 = 3.497942: "Rs 3.50 Cr (38.87% ...)".
//   Current page (no legs on file: Motilal whole): Equity 1.771196 / 9 = 19.68%; Debt 6.728804 / 9 = 74.76%; "Rs 3.50 Cr
//   (38.89% ...)". The 0.002058 Cr between them is Motilal Oswal's stated unhedged equity, which only the new dashboard reads
//   (KI-541). Conservative Equity 0-20%: +27.40 pts -> Within on both pages.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookBytes, loadLegacyHost } from '../../fixtures/make-books.ts';
import { committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { HARD_BOOKS } from '../../helpers/ips-hard-books.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { legacyIps } from '../../parity/legacy-ui.ts';
import { legacyReview } from '../../parity/lookthrough-compare.ts';
import { isLoaded } from '../../../app/src/ingest/load-base.ts';
import { matchLoaded } from '../../../app/src/engine/match/resolve-holdings.ts';
import { isIncluded } from '../../../app/src/engine/aggregate/totals.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { allocationBasisOf, allocationShares, IPS_PROFILES, ipsArbitrage, ipsUnsplitHybrid, isArbitrageFund, statedUnhedgedEquityPct, type IpsInput } from '../../../app/src/engine/ips.ts';
import { ipsActualsOf } from '../../../app/src/engine/ips-arbitrage.ts';
import { arbitrageSentence, buildIpsVM } from '../../../app/src/views/ips-vm.ts';
import { allocationRows } from '../../../app/src/insights/legacy-adapter.ts';

type Side = { effEq: number; effDebt: number; reit: number; commodity: number; listed: number | null; cash: number | null; unsplit: number; arb: number; note: string | null };
const run: Record<string, { cur: Side; nw: Side; cio: Record<string, number> | null; vm: ReturnType<typeof buildIpsVM> }> = {};

before(() => {
  const host = loadLegacyHost();
  const w0 = nodeWiring();
  const w = { ...w0, loadBaseFile: (...a: Parameters<typeof w0.loadBaseFile>) => { const l = w0.loadBaseFile(...a); return isLoaded(l) ? matchLoaded(l, committedMatchContext()).loaded : l; } };
  const ctx = committedLookthroughContext(), ratingMap = committedRatingMap();
  for (const id of ['H2', 'H5'] as const) {
    const bytes = bookBytes(host.XLSX, HARD_BOOKS[id]);
    const review = reviewOf(w, { id, bytes }).review;
    const lt = lookthroughForReview(review, ctx, { ratingMap, amcCapPct: 20 });
    const inp: IpsInput = { holdings: review.holdings, totals: review.totals, assets: review.assets, liquidity: review.liquidity,
      family: lt.scopes.find((s) => s.basis.scope.kind === 'family') ?? null, lookthroughs: new Map(lt.holdings.map((x) => [x.holdingId, x])), cost: null };
    const N = ipsActualsOf(inp), A = ipsArbitrage(inp);
    const { model } = legacyReview(host, bytes, review.holdings.filter(isIncluded));
    const L = legacyIps(host, model, null) as any;
    const cio = allocationRows(model);
    run[id] = {
      cur: { effEq: L.actuals.effEq, effDebt: L.actuals.effDebt, reit: L.actuals.reit, commodity: L.actuals.commodity, listed: L.actuals.listedOfEq, cash: L.actuals.cashEq,
        unsplit: L.unsplitHybrid.share, arb: L.arbitrage.cr, note: L.arbitrageNote },
      nw: { effEq: N.effEq.v!, effDebt: N.effDebt.v!, reit: N.reit.v!, commodity: N.commodity.v!, listed: N.listedOfEq.v, cash: N.cashEq.v,
        unsplit: ipsUnsplitHybrid(inp)?.share ?? 0, arb: A?.cr ?? 0, note: arbitrageSentence(A) },
      cio: cio.actuals,
      vm: buildIpsVM(N, IPS_PROFILES.indexOf('Conservative'), 'regular', ipsUnsplitHybrid(inp), null, undefined, null, A),
    };
  }
});

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;
const near = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol;
const rows = (s: Side): string[] => [pct(s.effEq), pct(s.effDebt), pct(s.reit), pct(s.commodity)];

describe('CR-0027 round 4: arbitrage funds on the IPS rows, both dashboards, by hand', () => {
  test('which funds are arbitrage funds: the category names arbitrage and the fund is no fund of funds; never the name alone', () => {
    assert.equal(isArbitrageFund('Arbitrage Fund', 'Kotak Arbitrage Fund(G)'), true);
    assert.equal(isArbitrageFund('Arbitrage Fund', 'Some Fund'), true);
    assert.equal(isArbitrageFund('Equity Savings', 'Axis Equity Savings Fund-Reg(G)'), false);
    assert.equal(isArbitrageFund('Balanced Advantage', 'Axis Balanced Advantage Fund-Reg(G)'), false);
    assert.equal(isArbitrageFund(null, 'Kotak Arbitrage Fund(G)'), false, 'not by the name alone');
    assert.equal(isArbitrageFund('FoF Income plus Arbitrage', 'Sample Income Plus Arbitrage FoF-Reg(G)'), false, 'a fund of funds keeps its class');
    assert.equal(isArbitrageFund('Fund of Funds - Arbitrage', 'Sample Arbitrage Fund'), false);
  });
  test('the shared rule: a stated hedge leaves its unhedged equity on Equity; no hedge stated, the whole fund on Debt; a Debt-class fund stays whole', () => {
    const cls = { eqCMV: 1, debtCMV: 2, reitCMV: 0, commodityCMV: 0 };
    const b = allocationBasisOf(cls, [], [{ cls: 'Hybrid', cmv: 2, unhedgedEquityPct: 0.1029 }, { cls: 'Hybrid', cmv: 1, unhedgedEquityPct: null },
      { cls: 'Equity', cmv: 1, unhedgedEquityPct: null }, { cls: 'Debt', cmv: 2, unhedgedEquityPct: 5 }]);
    const sh = allocationShares(b, 6);
    assert.ok(near(b.arbEq, 0.002058) && near(b.arbDebt, 5.997942), `${b.arbEq} ${b.arbDebt}`);
    assert.ok(near(sh.eqExp, 0.002058) && near(sh.debtExp, 5.997942), 'the Equity class less its arbitrage fund, the Debt class less its own and every arbitrage fund on Debt');
    assert.ok(near(sh.effEq + sh.effDebt, 1), 'no fund counts for more than its value');
    assert.ok(near(b.arbByHedge, 1.997942) && near(b.arbWhole, 4), `${b.arbByHedge} ${b.arbWhole}`);
    assert.equal(statedUnhedgedEquityPct(null), null);
    assert.equal(statedUnhedgedEquityPct({ equity: { weightPct: 70, hedgedPct: 100, hedgedFrom: 'flag' } } as never), null, 'the arbitrage flag states no hedge');
    assert.equal(statedUnhedgedEquityPct({ equity: { weightPct: 66.5124, hedgedPct: 66.6157 / 66.5124 * 100, hedgedFrom: 'rows' } } as never), 0, 'legs larger than the shares hedge all of them');
    assert.ok(near(statedUnhedgedEquityPct({ equity: { weightPct: 65.8991, hedgedPct: 65.7962 / 65.8991 * 100, hedgedFrom: 'rows' } } as never)!, 0.1029, 1e-9));
  });
  test('(i) a stated hedge and (ii) no hedge data, H2: a hedging hybrid that is no arbitrage fund (iii) is unchanged; both pages 42.63% / 57.37%', () => {
    const want = { effEq: 4.68916 / 11, effDebt: 6.31084 / 11 };
    for (const side of ['cur', 'nw'] as const) {
      const s = run.H2![side];
      assert.ok(near(s.effEq, want.effEq, 1e-7) && near(s.effDebt, want.effDebt, 1e-7), `${side} ${s.effEq} ${s.effDebt}`);
      assert.deepEqual(rows(s), ['42.63%', '57.37%', '0.00%', '0.00%'], side);
      assert.ok(near(s.effEq + s.effDebt + s.reit + s.commodity + s.unsplit, 1, 1e-9), `${side}: the identity`);
      assert.ok(near(s.arb, 3), `${side}: Rs 3.00 Cr of arbitrage funds on Debt`);
      assert.equal(s.note, 'Arbitrage funds counted as debt for these rows: Rs 3.00 Cr (27.27% of the portfolio).', side);
      assert.ok(near(s.listed!, 1), `${side}: the listed equity row reads the equity the rule leaves`);
    }
    assert.deepEqual(Object.values(run.H2!.cio!).map(pct), rows(run.H2!.cur), 'the CIO pages of the current page read the same rows');
    // the cash row is round 3's (8.50% current, 8.38% new: KI-541's negative cash row), not moved by the rule
    assert.deepEqual([pct(run.H2!.cur.cash!), pct(run.H2!.nw.cash!)], ['8.50%', '8.38%']);
  });
  test('(i), (ii), (iii) and (iv) together, H5: the conservative book no longer breaches its equity band because of arbitrage funds', () => {
    const nw = run.H5!.nw, cur = run.H5!.cur;
    assert.ok(near(nw.effEq, 1.773254 / 9, 1e-7) && near(nw.effDebt, 6.726746 / 9, 1e-7), `new ${nw.effEq} ${nw.effDebt}`);
    assert.ok(near(cur.effEq, 1.771196 / 9, 1e-9) && near(cur.effDebt, 6.728804 / 9, 1e-9), `current ${cur.effEq} ${cur.effDebt}`);
    assert.deepEqual(rows(nw), ['19.70%', '74.74%', '0.00%', '0.00%']);
    assert.deepEqual(rows(cur), ['19.68%', '74.76%', '0.00%', '0.00%']);
    for (const s of [nw, cur]) {
      assert.ok(near(s.unsplit, 0.5 / 9), 'the fund of funds is on no row, as before (iv)');
      assert.ok(near(s.effEq + s.effDebt + s.reit + s.commodity + s.unsplit, 1, 1e-9), 'the identity');
    }
    // KI-541: Motilal Oswal's stated unhedged equity, which only the new dashboard reads
    assert.ok(near(nw.effEq - cur.effEq, 0.002058 / 9, 1e-7));
    assert.equal(nw.note, 'Arbitrage funds counted as debt for these rows: Rs 3.50 Cr (38.87% of the portfolio).');
    assert.equal(cur.note, 'Arbitrage funds counted as debt for these rows: Rs 3.50 Cr (38.89% of the portfolio).');
    const eq = run.H5!.vm.rows.find((r) => r.key === 'effEq')!;
    assert.equal(eq.status, 'Within', 'Conservative, Equity 0-20%');
    assert.equal(run.H5!.vm.arbitrage, nw.note, 'under the table');
    assert.ok(run.H5!.vm.slide.notes.includes(nw.note!) && !run.H5!.vm.notes.includes(nw.note!), 'on C-12, and once on the screen');
    assert.deepEqual(Object.values(run.H5!.cio!).map(pct), rows(cur), 'the CIO pages of the current page read the same rows');
  });
  test('nothing is printed when no arbitrage fund is held', () => {
    assert.equal(arbitrageSentence(null), null);
    assert.equal(arbitrageSentence({ cr: 0, share: 0 }), null);
  });
});
