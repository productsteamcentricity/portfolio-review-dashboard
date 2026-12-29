// covers: E-114
// CR-0058 (D425, D435): the equity net of hedges is CIO-E1's own figure, to its last digit also where that test lists no finding, and is
// not known where a fund that is hybrid by E1's own test has no split on file. Invented funds and values; the shares are worked by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeHedges, equityContentKnown, fundBookKnown, fundBookKnownOf, hedgeOf, HYBRID_CATEGORY, leftOutNotes, netEquity } from '../../../app/src/commentary/net-equity.ts';
import { CIO_E1 } from '../../../app/src/insights/tests/cio-e1.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { REPO } from '../../helpers/sheetjs.ts';

type Own = FundSpec & { eq?: number; hedged?: number };
const factsOf = (fs: Own[]): PortfolioFacts => withDetail(book(fs, { pairs: [] }), { funds: Object.fromEntries(fs.map((f) => [f.key, { exp: f.eq === undefined ? null : { eq: f.eq, debt: 100 - f.eq, hedged: f.hedged ?? 0 } }])) });
const PLAIN: Own = { key: 'Large', cr: 17.3, cat: 'Large Cap Fund', eq: 100 }, BOND: Own = { key: 'Bond', cr: 2.9, cls: 'Debt', cat: 'Corporate Bond Fund', eq: 0 };

describe('the equity net of hedges', () => {
  test('the categories taken as hybrid are CIO-E1\'s: by what it does with a fund of each, and by the pattern in its file', () => {
    const HYBRID = ['Arbitrage Fund', 'Aggressive Hybrid Fund', 'Conservative Hybrid Fund', 'Balanced Hybrid Fund', 'Balanced Advantage Fund', 'Dynamic Asset Allocation', 'Multi Asset Allocation Fund', 'Multi-Asset Fund', 'Equity Savings Fund', 'EQUITY SAVINGS'];
    const OTHER = ['Large Cap Fund', 'Large & Mid Cap Fund', 'Multi Cap Fund', 'Flexi Cap Fund', 'ELSS', 'Focused Fund', 'Value Fund', 'Index Funds', 'Balanced', 'Dynamic Bond Fund', 'Corporate Bond Fund', 'Gold ETF', 'Fund of Funds', 'PMS', ''];
    for (const cat of [...HYBRID, ...OTHER]) {
      const f = factsOf([PLAIN, { key: 'X', cr: 3, cat }]), r = CIO_E1.evaluate(f), hybrid = !(r.kind === 'silent' && /^no hybrid line/.test(r.reason));
      assert.equal(HYBRID_CATEGORY.test(cat), hybrid, cat);
      assert.equal(hybrid, HYBRID.includes(cat), cat);
      // with no split on file: not known; the asset class where it is no hybrid fund
      assert.equal(netEquity(f) === null, hybrid, cat);
    }
    const own = /const HYBRID_CATEGORY = (\/.*\/i);/.exec(fs.readFileSync(path.join(REPO, 'app/src/insights/tests/cio-e1.ts'), 'utf8'))![1];
    assert.equal(String(HYBRID_CATEGORY), own);
  });
  test('a hybrid fund by its label, its flag or its category with no split: no figure, whether CIO-E1 lists a finding or is silent', () => {
    const split: Own = { key: 'Adv', cr: 1.1, cls: 'Hybrid', hybrid: true, cat: 'Balanced Advantage Fund', eq: 71.3, hedged: 9.7 };
    for (const big of [false, true]) {
      const base = [PLAIN, BOND, { ...split, cr: big ? 14 : 1.1 }];
      assert.equal(CIO_E1.evaluate(factsOf(base)).kind, big ? 'findings' : 'silent');
      assert.ok(netEquity(factsOf(base)));
      for (const x of [{ cls: 'Hybrid' }, { hybrid: true }, { cat: 'Equity Savings Fund' }]) {
        const f = factsOf([...base, { key: 'Unsplit', cr: 1.7, cat: 'Sectoral Fund', ...x }]);
        assert.equal(netEquity(f), null, JSON.stringify([big, x]));
        assert.equal(leftOutNotes(f, { net: true, ranges: false }).length, 1);
      }
    }
  });
  test('a line with no asset class, or one the application does not know: no figure (D436)', () => {
    for (const big of [false, true]) for (const cls of [undefined, 'Other']) {
      const f = factsOf([PLAIN, BOND, { key: 'Adv', cr: big ? 14 : 1.1, cls: 'Hybrid', hybrid: true, cat: 'Balanced Advantage Fund', eq: 71.3, hedged: 9.7 }, { key: 'Listed', cr: 0.4, cat: 'Mid & Small Cap' }]);
      const g = { ...f, funds: f.funds.map((x) => (/Listed/i.test(x.key) ? { ...x, assetClass: cls ?? null } : x)) };
      assert.ok(netEquity(f));
      assert.equal(netEquity(g), null);
    }
    const known = { value: 1, assetClass: 'Equity', category: 'Mid Cap Fund', flagged: false, split: false };
    assert.deepEqual([known, { ...known, assetClass: null, split: true }, { ...known, flagged: true }, { ...known, flagged: true, split: true }, { ...known, assetClass: 'Hybrid' }, { ...known, assetClass: 'Commodity' }, { ...known, value: -1 }, { ...known, value: 0, assetClass: null }].map(equityContentKnown), [true, false, false, true, false, true, false, true]);
  });
  test('whether a line belongs to the mutual-fund book, and to which house, is known by the product and the house it was given (D442)', () => {
    const own = { inclusion: { status: 'included' }, cmv: { kind: 'value', v: 1 }, product: 'Mutual Funds', productLabel: 'Mutual Funds', productDefaulted: false, instrumentName: 'Sample Fund', instrument: null, amcLabel: 'Sample House' };
    const of = (x: object): [boolean, boolean] => { const r = fundBookKnown({ ...own, ...x } as never); return [r.member, r.house]; };
    const none = { product: 'Not classified', productLabel: null, amcLabel: null };
    assert.deepEqual(of({}), [true, true]);
    assert.deepEqual(of({ productLabel: null, productDefaulted: true }), [true, true]); // a blank product of the base file
    assert.deepEqual(of({ amcLabel: null }), [true, false]);
    assert.deepEqual(of(none), [false, false]);
    for (const p of ['PMS', 'AIF', 'SIF', 'Direct Equity']) assert.deepEqual(of({ product: p, productLabel: p, amcLabel: null }), [true, true], p);
    for (const cmv of [{ kind: 'value', v: 0 }, { kind: 'value', v: -1 }, { kind: 'missing' }]) assert.deepEqual(of({ ...none, cmv }), [true, true]);
    assert.deepEqual(fundBookKnownOf([own, { ...own, amcLabel: '' }] as never), { funds: true, houses: false });
    assert.deepEqual(fundBookKnownOf([own, { ...own, ...none }] as never), { funds: false, houses: false });
  });
  test('where CIO-E1 is silent the figure is the share worked out from the splits, to six decimals', () => {
    let silent = 0;
    for (const [cr, eq, hedged] of [[1.1, 71.3, 9.7], [0.37, 66.67, 33.33], [1.93, 34.11, 0], [0.71, 12.9, 71.7], [2.03, 41.7, 17.9]] as const) for (const more of [0, 0.013, 3.77]) {
      const f = factsOf([{ ...PLAIN, cr: PLAIN.cr + more }, BOND, { key: 'Adv', cr, cls: 'Hybrid', hybrid: true, cat: 'Balanced Advantage Fund', eq, hedged }]);
      const r = CIO_E1.evaluate(f), want = ((PLAIN.cr + more + (cr * eq * (1 - hedged / 100)) / 100) / (PLAIN.cr + more + BOND.cr + cr)) * 100, got = netEquity(f)!;
      if (r.kind === 'silent') silent++;
      assert.ok(Math.abs(got.pct - want) < 5e-7, `${got.pct} and ${want}`);
      assert.equal(got.hedged, hedged > 0);
      // the share before hedges is told from it also here
      const gross = ((PLAIN.cr + more + (cr * eq) / 100) / (PLAIN.cr + more + BOND.cr + cr)) * 100;
      assert.equal(beforeHedges(hedgeOf(f), gross), hedged > 0 && gross.toFixed(2) !== want.toFixed(2));
      assert.equal(beforeHedges(hedgeOf(f), got.pct), false);
    }
    assert.equal(silent, 15);
  });
  test('the note names the funds a share leaves out: a fund labelled Equity is whole in the shares against the ranges', () => {
    const f = factsOf([PLAIN, BOND, { key: 'Savings', cr: 1, cat: 'Equity Savings Fund' }, { key: 'Adv', cr: 0.8, cls: 'Hybrid', hybrid: true, cat: 'Balanced Advantage Fund' }]);
    assert.deepEqual(leftOutNotes(f, { net: false, ranges: false }), []);
    assert.deepEqual(leftOutNotes(f, { net: false, ranges: true }), ['Shares that count the hybrid funds leave out a hybrid fund (3.64% of the portfolio) with no split into equity and debt on file.',
      'The equity against its range counts in full a hybrid fund (4.55% of the portfolio) with no split into equity and debt on file.']);
    assert.deepEqual(leftOutNotes(f, { net: true, ranges: false }), ['Shares that count the hybrid funds leave out 2 hybrid funds (8.18% of the portfolio) with no split into equity and debt on file.']);
    assert.equal(leftOutNotes(f, { net: true, ranges: true }).length, 3);
    assert.deepEqual(leftOutNotes(factsOf([PLAIN, BOND]), { net: true, ranges: true }), []);
  });
});
