// covers: E-45
// "Portfolio at a glance" (app/src/observations/glance.ts, the live Current Portfolio sentences) at and around each threshold on
// hand-made books worked by hand; proposals With Rebalancing only; a sentence a shown card states is dropped and listed.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { glanceOf, glanceShown, type GlanceBook } from '../../../app/src/observations/glance.ts';

const base = (o: Partial<GlanceBook> = {}): GlanceBook => ({
  assets: [{ k: 'Equity', pct: 60 }, { k: 'Debt', pct: 40 }], products: [{ k: 'Mutual Funds', cmv: 60 }, { k: 'Bonds', cmv: 40 }], totalCmv: 100,
  mcap: null, debt: null, amc: null, liquidity: null, ...o,
});
const rb = (b: GlanceBook, id: string): string | undefined => Object.values(glanceOf(b)).flat().find((s) => s.id === id)?.rb;

describe('Portfolio at a glance at its thresholds', () => {
  test('A1: the profile at 85, 60 and 40% equity, the mix and the market-cap skew', () => {
    assert.equal(rb(base(), 'A1'), 'The overall portfolio asset allocation reflects a growth-oriented risk profile, with 60.00% equity, 40.00% debt.');
    assert.match(rb(base({ assets: [{ k: 'Equity', pct: 59.99 }, { k: 'Debt', pct: 40.01 }] }), 'A1')!, /a balanced risk profile/);
    assert.match(rb(base({ assets: [{ k: 'Equity', pct: 85 }, { k: 'Debt', pct: 15 }] }), 'A1')!, /an aggressive risk profile/);
    assert.match(rb(base({ assets: [{ k: 'Equity', pct: 39.99 }, { k: 'Debt', pct: 60.01 }] }), 'A1')!, /a conservative risk profile/);
    const mc = (l: number, m: number, s: number) => rb(base({ mcap: [{ k: 'Large Cap', pct: l }, { k: 'Mid Cap', pct: m }, { k: 'Small Cap', pct: s }] }), 'A1')!;
    assert.match(mc(60, 20, 20), /\. Within the equity sleeve, market-cap allocation is distributed as: 60\.00% large-cap, 20\.00% mid-cap, 20\.00% small-cap, a large-cap-led construction\.$/);
    assert.match(mc(45, 30, 25), /, a mid\/small-cap tilt\.$/);
    assert.match(mc(46, 30, 24), /, broadly spread across market caps\.$/);
  });

  test('A2: debt of 5% or more with its averages; the high-grade clause at 50%', () => {
    const d = (share: number, hg: number) => rb(base({ assets: [{ k: 'Equity', pct: 100 - share }, { k: 'Debt', pct: share }], debt: { ytm: 7.255, modDur: 3.456, highGradePct: hg } }), 'A2');
    assert.equal(d(5, 50), 'The debt book carries an average yield to maturity of 7.26% and a modified duration of 3.46 years, with 50.00% in sovereign / AAA-equivalent paper, keeping credit and interest-rate risk well contained.');
    assert.equal(d(5, 49.99), 'The debt book carries an average yield to maturity of 7.26% and a modified duration of 3.46 years.');
    assert.equal(d(4.99, 90), undefined);
    assert.equal(rb(base({ debt: { ytm: null, modDur: null, highGradePct: 90 } }), 'A2'), undefined, 'no average: silent');
  });

  test('B: the products largest first; one product at 85% and 99.5%, its proposal apart', () => {
    assert.equal(rb(base(), 'B1'), 'By product, the portfolio is invested 60.00% Mutual Funds, 40.00% Bonds.');
    assert.equal(rb(base({ products: [{ k: 'Mutual Funds', cmv: 85 }, { k: 'Bonds', cmv: 15 }] }), 'B2'), 'The book is predominantly (85.00%) in mutual funds.');
    assert.equal(rb(base({ products: [{ k: 'Mutual Funds', cmv: 99.5 }, { k: 'Bonds', cmv: 0.5 }] }), 'B2'), 'The book is entirely in mutual funds.');
    assert.equal(rb(base({ products: [{ k: 'Mutual Funds', cmv: 84.99 }, { k: 'Bonds', cmv: 15.01 }] }), 'B2'), undefined);
    const r = glanceOf(base({ products: [{ k: 'Mutual Funds', cmv: 90 }, { k: 'Bonds', cmv: 10 }] }));
    assert.deepEqual(glanceShown(r, 'RO', new Set()).sections.product.length, 2);
    assert.equal(glanceShown(r, 'RO', new Set()).keptForRb, 1);
    assert.equal(glanceShown(r, 'RB', new Set()).sections.product[2], 'Selective PMS and AIF strategies, from Centricity\'s focused list, would broaden the product mix.');
    // CON-03 shown: the fact is the card's; the sentence is dropped and listed
    const s = glanceShown(r, 'RB', new Set(['CON-03']));
    assert.deepEqual(s.dropped, [{ id: 'B2', ruleId: 'CON-03' }]);
    assert.equal(s.sections.product.length, 2);
  });

  test('C: a breach and where to trim (With Rebalancing only); none; houses not given', () => {
    const amc = (houses: { name: string; pct: number; breach: boolean }[], notGiven: GlanceBook['amc'] extends infer A ? A extends { notGiven: infer N } ? N : never : never = null) => base({ amc: { capPct: 20, houses, notGiven } });
    const b = amc([{ name: 'House A', pct: 25, breach: true }, { name: 'House B', pct: 20, breach: false }, { name: 'House C', pct: 15, breach: false }]);
    assert.equal(rb(b, 'C1'), 'House A (25.00%) breaches Centricity\'s 20% per-AMC cap of the mutual-fund book.');
    assert.equal(rb(b, 'C2'), 'Trimming House A back toward the 20% cap and redeploying into other quality houses already held (House B, House C) would reduce house-level concentration without disturbing the asset mix.');
    assert.equal(glanceShown(glanceOf(b), 'RO', new Set()).sections.amc.length, 1);
    assert.deepEqual(glanceShown(glanceOf(b), 'RO', new Set(['CON-01'])).sections.amc, [], 'CON-01 states the breach');
    assert.equal(rb(amc([{ name: 'House B', pct: 20, breach: false }]), 'C3'), 'No single fund house exceeds Centricity\'s 20% per-AMC cap (largest is House B at 20.00%), indicating well-diversified AMC exposure across the mutual-fund book.');
    assert.match(rb(amc([{ name: 'House B', pct: 60, breach: false }], { count: 2, pct: 40, capSafe: false }), 'C4')!, /The named houses cover 60\.00% of the mutual-fund book and 40\.00% \(2 holdings\) has no AMC given\. AMC diversification cannot be confirmed until those holdings carry an AMC\.$/);
    assert.equal(rb(amc([], { count: 1, pct: 100, capSafe: null }), 'C5'), 'The only mutual-fund holding has no AMC given (AMC not given, 100.00% of the mutual-fund book), so concentration by fund house cannot be assessed against Centricity\'s 20% per-AMC cap.');
    assert.deepEqual(glanceOf(base()).amc, [], 'no cap test (a client\'s book): no sentence');
  });

  test('D: the liquidity split; the lines named when there are more than two; silent without', () => {
    assert.equal(rb(base({ liquidity: [{ k: 'Open Ended', pct: 80 }, { k: 'Close Ended', pct: 20 }] }), 'D1'), 'Liquidity-wise, 80.00% of the portfolio is in open-ended / readily liquid structures and 20.00% in close-ended or structured / locked-in instruments.');
    assert.match(rb(base({ liquidity: [{ k: 'Open Ended', pct: 70 }, { k: 'Close Ended', pct: 20 }, { k: 'Interval', pct: 10 }] }), 'D1')!, /\(split: Open Ended 70\.00%, Close Ended 20\.00%, Interval 10\.00%\)\.$/);
    assert.equal(rb(base(), 'D1'), undefined);
  });

  test('no long dash anywhere', () => {
    const r = glanceOf(base({ mcap: [{ k: 'Large Cap', pct: 70 }], products: [{ k: 'Mutual Funds', cmv: 100 }], amc: { capPct: 20, houses: [{ name: 'A', pct: 30, breach: true }, { name: 'B', pct: 10, breach: false }], notGiven: null }, liquidity: [{ k: 'Open Ended', pct: 100 }] }));
    for (const s of Object.values(r).flat()) assert.doesNotMatch(`${s.rb} ${s.ro ?? ''}`, /[–—]/);
  });
});
