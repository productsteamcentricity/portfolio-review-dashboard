// covers: E-45 KI-535
// The SWOT rules (app/src/observations/swot.ts) at and around each threshold, on hand-made books whose figures are worked by
// hand; D211 (a) the periodic bullet never prints, (b) Review Only shows facts and counts the proposals, (c) no long dash.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { keptLine, pct2, swotOf, swotShown, SWOT_QUADRANTS, type SwotBook, type SwotHolding } from '../../../app/src/observations/swot.ts';

const H = (o: Partial<SwotHolding> & { cmv: number }): SwotHolding => ({
  name: 'Sample Fund', asset: 'Equity', product: 'Mutual Funds', category: '', xirr: null, bmXirr: null, src: null, share: false, indianIsin: false, commodity: false, ...o,
});
/** A book of the holdings: the asset shares are the holdings' own (cmv over the total). CR-0028: a sleeve of one holding
 *  carries that holding's figures (the sleeve rule); a sleeve of several holdings has none unless the test gives it. */
function book(hs: SwotHolding[], extra: Partial<SwotBook> = {}): SwotBook {
  const total = hs.reduce((s, h) => s + h.cmv, 0);
  const by = new Map<string, number>();
  const members = new Map<string, SwotHolding[]>();
  for (const h of hs) { by.set(h.asset, (by.get(h.asset) ?? 0) + h.cmv); members.set(h.asset, [...(members.get(h.asset) ?? []), h]); }
  const sleeves = Object.fromEntries([...members].map(([a, ms]) => [a, { cmv: by.get(a)!, xirr: ms.length === 1 ? ms[0]!.xirr : null, bmXirr: ms.length === 1 ? ms[0]!.bmXirr : null, coverage: null }]));
  return { holdings: hs, totalCmv: total, assets: [...by].map(([k, v]) => ({ k, pct: v / total * 100 })), liquidity: null, equity: null, overlapPairs: null, amcBreaches: [], perf: null, drags: null, sleeves, ...extra };
}
const ids = (b: SwotBook) => Object.fromEntries(SWOT_QUADRANTS.map((q) => [q, swotOf(b)[q].map((s) => s.id)]));
const has = (b: SwotBook, id: string): boolean => SWOT_QUADRANTS.some((q) => swotOf(b)[q].some((s) => s.id === id));
const text = (b: SwotBook, id: string): string => SWOT_QUADRANTS.flatMap((q) => swotOf(b)[q]).find((s) => s.id === id)!.rb;

describe('SWOT rules at their thresholds', () => {
  test('pct2 is the live two-decimal format', () => {
    assert.equal(pct2(12.345), '12.35%');
    assert.equal(pct2(0.005), '0.01%');
    assert.equal(pct2(60), '60.00%');
  });

  test('S1: three classes of 2% or more, equity and debt each under 85%', () => {
    // 60 equity, 30 debt, 10 gold: three classes
    const b = book([H({ cmv: 60 }), H({ cmv: 30, asset: 'Debt' }), H({ cmv: 10, asset: 'Commodity' })]);
    assert.equal(text(b, 'S1'), 'Well-diversified allocation across Equity, Debt, Gold/Commodities spreads the portfolio\'s return drivers rather than relying on one asset class.');
    // gold at 1.99 of 100: two classes only
    assert.ok(!has(book([H({ cmv: 68.01 }), H({ cmv: 30, asset: 'Debt' }), H({ cmv: 1.99, asset: 'Commodity' })]), 'S1'));
    // gold at exactly 2: three classes
    assert.ok(has(book([H({ cmv: 68 }), H({ cmv: 30, asset: 'Debt' }), H({ cmv: 2, asset: 'Commodity' })]), 'S1'));
    // equity at 85: not diversified
    assert.ok(!has(book([H({ cmv: 85 }), H({ cmv: 10, asset: 'Debt' }), H({ cmv: 5, asset: 'Commodity' })]), 'S1'));
  });

  test('S2 at 60% of the matched value; W4 names the three furthest behind and splits at the proposal', () => {
    // 60 ahead, 40 behind: 60.00%
    const b = book([H({ cmv: 60, xirr: 12, bmXirr: 10 }), H({ cmv: 40, name: 'Lag Fund', xirr: 8, bmXirr: 10 })]);
    assert.equal(text(b, 'S2'), '60.00% of CMV (across 2 holdings with return data) is in funds performing at or ahead of their benchmark XIRR, consistent performance versus benchmark.');
    assert.ok(!has(book([H({ cmv: 59.99, xirr: 12, bmXirr: 10 }), H({ cmv: 40.01, xirr: 8, bmXirr: 10 })]), 'S2'));
    const w4 = swotOf(b).weaknesses.find((s) => s.id === 'W4')!;
    assert.equal(w4.ro, '1 of 2 holdings are trailing their benchmark XIRR (e.g. Lag Fund).');
    assert.equal(w4.rb, '1 of 2 holdings are trailing their benchmark XIRR (e.g. Lag Fund); these warrant review for possible replacement.');
    // equal to the benchmark is not trailing
    assert.ok(!has(book([H({ cmv: 1, xirr: 10, bmXirr: 10 })]), 'W4'));
  });

  test('S3 at 65% open-ended; T3 at 20% close-ended', () => {
    const liq = (open: number) => book([H({ cmv: 100 })], { liquidity: [{ k: 'Open Ended', pct: open }, { k: 'Close Ended', pct: 100 - open }] });
    assert.ok(has(liq(65), 'S3'));
    assert.ok(!has(liq(64.99), 'S3'));
    assert.equal(text(liq(80), 'T3'), 'Close-ended / structured instruments account for 20.00% of the portfolio; liquidity risk should be monitored around their lock-in and redemption windows.');
    assert.ok(!has(liq(80.01), 'T3'));
    // no liquidity: neither, and no zero printed
    assert.ok(!has(book([H({ cmv: 100 })]), 'S3') && !has(book([H({ cmv: 100 })]), 'T3'));
  });

  test('S4, W1 sectors and stock, W3, T1, O7 on the equity look-through; silent without it', () => {
    const eq = { mcap: [{ k: 'Large Cap', pct: 50 }, { k: 'Mid Cap', pct: 30 }, { k: 'Small Cap', pct: 5 }, { k: 'Others', pct: 15 }],
      sectors: [{ k: 'Financials', pct: 35 }, { k: 'IT', pct: 10 }, { k: 'Energy', pct: 4.99 }], stocks: [{ k: 'Bank A', pct: 10 }, { k: 'B', pct: 9 }, { k: 'C', pct: 8 }, { k: 'D', pct: 7 }, { k: 'E', pct: 6 }] };
    const b = book([H({ cmv: 100 })], { equity: eq });
    assert.equal(text(b, 'S4'), 'The equity sleeve spans Large, Mid and Small caps (50.00% large-cap, 30.00% mid-cap, 5.00% small-cap, 15.00% others), spreading market-cap risk rather than concentrating in one segment.');
    // top three sectors 49.99 < 50: the single sector at 35 instead; the stock at 10
    assert.match(text(b, 'W1'), /a single equity sector \(Financials, 35\.00% of the equity sleeve\); a single stock \(Bank A, 10\.00% of the equity sleeve\); this raises/);
    // top five stocks 40.00: at the threshold
    assert.equal(text(b, 'W3'), 'The top 5 stocks account for 40.00% of the equity sleeve, concentrating returns in a narrow set of names.');
    assert.equal(text(b, 'T1'), 'Concentrated exposure to Financials (35.00% of equity) and Bank A (10.00% of equity) raises drawdown risk if that segment corrects.');
    // large 50 < 55 and mid+small 35 >= 25: no index-fund proposal
    assert.ok(!has(b, 'O7'));
    const b2 = book([H({ cmv: 100 })], { equity: { ...eq, mcap: [{ k: 'Large Cap', pct: 55 }, { k: 'Mid Cap', pct: 40.01 }, { k: 'Small Cap', pct: 4.99 }], sectors: [{ k: 'A', pct: 20 }, { k: 'Others', pct: 40 }, { k: 'B', pct: 20 }, { k: 'C', pct: 10 }], stocks: [{ k: 'S', pct: 9.99 }] } });
    assert.ok(has(b2, 'O7'));
    assert.ok(!has(b2, 'S4'), 'small cap under 5: two tiers');
    // CR-0087: one size above half of the shares held: the sizes, and no word on risk that is spread; an arbitrage fund's cash is no part of the half
    const sizes = (large: number, mid: number, small: number) => [{ k: 'Large Cap', pct: large }, { k: 'Mid Cap', pct: mid }, { k: 'Small Cap', pct: small }];
    assert.equal(text(book([H({ cmv: 100 })], { equity: { ...eq, mcap: sizes(50.01, 30, 19.99) } }), 'S4'), 'The equity sleeve spans Large, Mid and Small caps (50.01% large-cap, 30.00% mid-cap, 19.99% small-cap).');
    const beside = (held: ReturnType<typeof sizes>) => book([H({ cmv: 100 })], { equity: { ...eq, mcap: held.map((m) => ({ ...m, pct: m.pct * 0.6 })), beside: { cash: 40, onShares: { ...eq, mcap: held } } } } as never);
    assert.equal(text(beside(sizes(15, 70, 15)), 'S4'), 'The equity sleeve spans Large, Mid and Small caps (9.00% large-cap, 42.00% mid-cap, 9.00% small-cap, 40.00% cash of arbitrage funds).');
    assert.match(text(beside(sizes(45, 40, 15)), 'S4')!, /40\.00% cash of arbitrage funds\), spreading market-cap risk rather than concentrating in one segment\.$/);
    assert.match(text(b2, 'W1'), /the top 3 sectors \(A 20\.00%, B 20\.00%, C 10\.00% = 50\.00% of the equity sleeve/);
    assert.ok(!has(b2, 'T1'));
    for (const id of ['S4', 'W3', 'T1', 'O7']) assert.ok(!has(book([H({ cmv: 100 })]), id), id);
  });

  test('S5 at 10% and 75% passive of the matched funds; O4 above 80%', () => {
    const p = (passive: number) => book([H({ cmv: passive, src: 'MF', category: 'Index Funds' }), H({ cmv: 100 - passive, src: 'MF' })]);
    assert.ok(has(p(10), 'S5') && has(p(75), 'S5'));
    assert.ok(!has(p(9.99), 'S5') && !has(p(75.01), 'S5'));
    assert.ok(!has(p(80), 'O4') && has(p(80.01), 'O4'));
    const o4 = swotOf(p(90)).opportunities.find((s) => s.id === 'O4')!;
    assert.equal(o4.ro, 'The mutual-fund book is 90.00% passive (index funds/ETFs).');
  });

  test('S6 the standout sleeve: 10% of the book and 0.5 points ahead', () => {
    // equity 90 at 15 vs 14 (1.0 ahead); debt 10 at 8 vs 7.5 (0.5 ahead): equity wins
    const b = book([H({ cmv: 90, xirr: 15, bmXirr: 14 }), H({ cmv: 10, asset: 'Debt', xirr: 8, bmXirr: 7.5 })]);
    assert.equal(text(b, 'S6'), 'The Equity sleeve (90.00% of the book) is the standout performer, at 15.00% XIRR versus its blended benchmark 14.00%.');
    assert.ok(!has(book([H({ cmv: 100, xirr: 15, bmXirr: 14.51 })]), 'S6'));
  });

  test('CR-0028: S6 and O9 read the sleeve rule, never the holdings averaged; a share under 100% is stated', () => {
    // two Equity holdings: no sleeve figure given, so no S6 (before, 15.00% and 14.00% averaged by value)
    assert.ok(!has(book([H({ cmv: 45, xirr: 15, bmXirr: 14 }), H({ cmv: 45, xirr: 15, bmXirr: 14 }), H({ cmv: 10, asset: 'Debt', xirr: 8, bmXirr: 8 })]), 'S6'));
    const b = book([H({ cmv: 45, xirr: 15, bmXirr: 14 }), H({ cmv: 45, xirr: 15, bmXirr: 14 })],
      { sleeves: { Equity: { cmv: 90, xirr: 13.0951, bmXirr: 12, coverage: 2.41 / 2.59 } } });
    assert.equal(text(b, 'S6'), 'The Equity sleeve (100.00% of the book) is the standout performer, at 13.10% XIRR versus its blended benchmark 12.00%, on the 93% of its value that has transactions.');
    const o = book([H({ cmv: 50, asset: 'Debt', xirr: 7 }), H({ cmv: 50, xirr: 10 })],
      { sleeves: { Debt: { cmv: 50, xirr: 7, bmXirr: null, coverage: 0.95 }, Equity: { cmv: 50, xirr: 10, bmXirr: null, coverage: null } } });
    assert.equal(swotOf(o).opportunities.find((s) => s.id === 'O9')!.ro, 'About 50.00% of the book (the Debt sleeve, 7.00% XIRR on 95% of its value) anchors stability but caps upside relative to the Equity sleeve (10.00%).');
  });

  test('W1 asset, product and fund-house concentration; T2 the houses', () => {
    const b = book([H({ cmv: 85 }), H({ cmv: 15, asset: 'Debt', product: 'Bonds' })], { amcBreaches: [{ k: 'House A', pct: 25 }] });
    assert.equal(text(b, 'W1'), 'The portfolio shows concentration in a single asset class (Equity, 85.00%); a single product category (Mutual Funds, 85.00%); House A (25.00%) of the mutual-fund book; this raises manager-, sector- and house-level concentration risk.');
    assert.equal(text(b, 'T2'), 'Concentration in House A raises AMC-specific risk: a fund-manager change or strategy drift at that house would have an outsized portfolio impact.');
    assert.ok(has(b, 'O2'), 'a single product: the PMS/AIF proposal');
    assert.ok(!has(book([H({ cmv: 84.99 }), H({ cmv: 15.01, asset: 'Debt', product: 'Bonds' })]), 'W1'));
    // CR-0068: what is not classified is no class, so it is no concentration in one
    assert.ok(!has(book([H({ cmv: 48, asset: 'Not classified', product: 'PMS' }), H({ cmv: 40, asset: 'Not classified', product: 'Structured Product' }), H({ cmv: 12 })]), 'W1'));
  });

  test('W2 and O3 above 40% overlap, the largest pair', () => {
    const b = book([H({ cmv: 100 })], { overlapPairs: [{ a: 'F1', b: 'F2', pct: 40 }, { a: 'F1', b: 'F3', pct: 40.01 }, { a: 'F2', b: 'F3', pct: 55.5 }] });
    assert.equal(text(b, 'W2'), 'Several fund pairs show elevated overlap (e.g. F2 and F3 at 55.50%), resulting in redundant underlying holdings.');
    assert.equal(text(b, 'O3'), 'Consolidating overlapping schemes (e.g. F2 / F3) into differentiated strategies would improve capital efficiency and reduce duplication.');
    assert.ok(!has(book([H({ cmv: 100 })], { overlapPairs: [{ a: 'F1', b: 'F2', pct: 40 }] }), 'W2'));
  });

  test('W5 and O6: three holdings each under 1.50%', () => {
    const b = book([H({ cmv: 95.51 }), H({ cmv: 1.49 }), H({ cmv: 1.5 }), H({ cmv: 1.49 })]);
    assert.ok(!has(b, 'W5'), '1.50 is not below 1.50: two only');
    assert.ok(!has(book([H({ cmv: 95.5 }), H({ cmv: 1.5 }), H({ cmv: 1.5 }), H({ cmv: 1.5 })]), 'W5'), 'three at exactly 1.50%');
    const b3 = book([H({ cmv: 95.53 }), H({ cmv: 1.49 }), H({ cmv: 1.49 }), H({ cmv: 1.49 })]);
    assert.equal(text(b3, 'W5'), '3 holdings each sit below 1.50% of the portfolio, adding complexity without materially changing exposure (over-diversification).');
    assert.ok(has(b3, 'O6'));
  });

  test('W6: debt of 10% or more, half of it in liquidity buckets', () => {
    const b = book([H({ cmv: 90 }), H({ cmv: 5, asset: 'Debt', category: 'Liquid Fund' }), H({ cmv: 5, asset: 'Debt', category: 'Gilt' })]);
    const w6 = swotOf(b).weaknesses.find((s) => s.id === 'W6')!;
    assert.equal(w6.ro, '50.00% of the debt sleeve sits in low-yielding liquidity buckets (arbitrage / liquid / money-market / low-duration), capping the income the book generates.');
    assert.match(w6.rb, /generates; absent a near-term liquidity need, this can be consolidated/);
    assert.ok(!has(book([H({ cmv: 90.01 }), H({ cmv: 4.99, asset: 'Debt', category: 'Liquid Fund' }), H({ cmv: 5, asset: 'Debt' })]), 'W6'));
  });

  test('O1 the classes under 5% (REITs under 2%), O8 gold under 5% that returned 20%', () => {
    const b = book([H({ cmv: 95 }), H({ cmv: 4.99, asset: 'Commodity', commodity: true, xirr: 20 }), H({ cmv: 0.01, asset: 'Debt' })]);
    const o1 = swotOf(b).opportunities.find((s) => s.id === 'O1')!;
    assert.match(o1.ro!, /^The portfolio has limited or no exposure to: Debt \(a stabiliser that cushions equity drawdowns\); Gold \/ Commodities \(.*\); REITs \/ InvITs \(real-asset income and diversification\)\.$/);
    assert.match(o1.rb, /\. Selectively adding these would broaden diversification/);
    const o8 = swotOf(b).opportunities.find((s) => s.id === 'O8')!;
    assert.equal(o8.ro, 'Gold / commodities have returned 20.00% yet represent only 4.99% of the book.');
    assert.ok(!has(book([H({ cmv: 95 }), H({ cmv: 5, asset: 'Commodity', commodity: true, xirr: 30 })]), 'O8'));
    assert.ok(!has(book([H({ cmv: 96 }), H({ cmv: 4, asset: 'Commodity', commodity: true, xirr: 19.99 })]), 'O8'));
  });

  test('O9: the largest sleeve of half the book 3 points behind the best', () => {
    const b = book([H({ cmv: 50, asset: 'Debt', xirr: 7 }), H({ cmv: 50, xirr: 10 })]);
    // equal weights: the first sleeve is the largest (stable sort), Debt at 7 against Equity at 10: 3.00 behind
    assert.equal(swotOf(b).opportunities.find((s) => s.id === 'O9')!.ro, 'About 50.00% of the book (the Debt sleeve, 7.00% XIRR) anchors stability but caps upside relative to the Equity sleeve (10.00%).');
    assert.ok(!has(book([H({ cmv: 50, asset: 'Debt', xirr: 7.01 }), H({ cmv: 50, xirr: 10 })]), 'O9'));
  });

  test('T4 to T6 the performance tables; T7 the IRR file drags; silent without them', () => {
    const perf = [{ cols: ['1Y', '3Y'], groups: [{ funds: [{ name: 'F1', r: { '1Y': 5, '3Y': 12 } }, { name: 'F2', r: { '1Y': 7 } }], bench: { name: 'Index', r: { '1Y': 6, '3Y': 12, '5Y': 1 } } }] }];
    const b = book([H({ cmv: 100 })], { perf, drags: [{ name: 'Loss Fund', xirr: -4, contribution: -0.4 }] });
    assert.equal(text(b, 'T4'), 'In the performance tables, 1 fund is behind its category benchmark on trailing 1-year returns (e.g. F1 (5.00% vs Index 6.00%)); continued relative weakness here is a further drag on the portfolio.');
    assert.ok(!has(b, 'T5'), 'equal to the benchmark is not behind');
    assert.ok(!has(b, 'T6'), 'the table has no 5Y column');
    assert.equal(swotOf(b).threats.find((s) => s.id === 'T7')!.ro, 'On a Fund IRR basis, 1 holding is making a negative weighted contribution to portfolio IRR (e.g. Loss Fund (-4.00% IRR, -0.40% contribution)); these positions are dragging overall returns.', 'Review Only: the fact, no proposal');
    assert.equal(text(b, 'T7'), 'On a Fund IRR basis, 1 holding is making a negative weighted contribution to portfolio IRR (e.g. Loss Fund (-4.00% IRR, -0.40% contribution)); these positions are dragging overall returns and warrant review.');
    assert.deepEqual(ids(book([H({ cmv: 100 })])).threats, []);
  });

  test('D211: no periodic bullet, no long dash; Review Only keeps the facts and counts the proposals', () => {
    const b = book([H({ cmv: 85 }), H({ cmv: 15, asset: 'Debt', product: 'Bonds' })], { overlapPairs: [{ a: 'F1', b: 'F2', pct: 60 }] });
    const r = swotOf(b);
    const all = SWOT_QUADRANTS.flatMap((q) => r[q]).flatMap((s) => [s.rb, s.ro ?? '']);
    assert.ok(!all.some((t) => /Periodic rebalancing/.test(t)));
    assert.ok(!all.some((t) => /[–—]/.test(t)));
    const ro = swotShown(r, 'RO').opportunities, rb = swotShown(r, 'RB').opportunities;
    // O1 (fact part shown), O2 and O3 (proposals only): three kept
    assert.equal(ro.keptForRb, 3);
    assert.equal(ro.sentences.length, 1);
    assert.equal(rb.sentences.length, 3);
    assert.equal(keptLine(3), '3 proposals are shown in the Portfolio Review with Rebalancing mode only.');
    assert.equal(keptLine(1), '1 proposal is shown in the Portfolio Review with Rebalancing mode only.');
    assert.equal(keptLine(0), null);
  });

  test('a scope with no market value gives four empty boxes', () => {
    assert.deepEqual(ids(book([H({ cmv: 0 })])), { strengths: [], weaknesses: [], opportunities: [], threats: [] });
  });
});
