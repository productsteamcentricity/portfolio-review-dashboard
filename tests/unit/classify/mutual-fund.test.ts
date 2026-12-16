// covers: E-23 E-41 E-132 E-147 KI-099 KI-513
// W-165 (the owner's ruling of 16 Dec 2026; D195): one reader decides whether a HOLDING is a mutual fund, for the
// fund-house book, fund quality, the Quants block, the weighted returns and the tax class
// (app/src/engine/classify/mutual-fund.ts). Every expected answer below was written by hand before the reader was run.
// Invented names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readMutualFund, type MutualFundHolding } from '../../../app/src/engine/classify/mutual-fund.ts';
import { classifyHolding, INST, TAX_WHY } from '../../../app/src/engine/tax/classify.ts';
import type { InstrumentRef } from '../../../app/src/model/ids.ts';

const FUND_NAME = 'Zeta Invented Flexi Cap Fund - Regular Plan - Growth';
const SHARE_NAME = 'Zeta Invented Industries Ltd';
const h = (product: string, instrumentName = FUND_NAME, instrument: InstrumentRef | null = null): MutualFundHolding => ({ product, instrumentName, instrument });
const ref = (productClass: InstrumentRef['productClass'], confidence: InstrumentRef['resolution']['confidence'], vendorKey = 'zeta invented key'): InstrumentRef =>
  ({ productClass, vendorKey, nameKey: 'zeta', resolution: { method: confidence === 'pinned' ? 'alias-pin' : 'name-match', confidence } });

// [product, is a mutual fund, how] with a fund name and no match. "holding" rows are decided by the holding (here its
// name says a fund); the same rows with a share's name are checked below.
const TABLE: ReadonlyArray<readonly [string, boolean, string]> = [
  // today's test (step 0): unchanged
  ['Mutual Funds', true, 'book-word'], ['mutual fund', true, 'book-word'], ['MUTUAL FUNDS', true, 'book-word'], ['Index Funds', true, 'book-word'],
  ['ETF', true, 'book-word'], ['Gold ETF', true, 'book-word'], ['FoF', true, 'book-word'], ['Fund of Funds', true, 'book-word'],
  ['Mutual Fund SIP', true, 'book-word'], ['Mutual Fund SIF', true, 'book-word'], ['Mutual Fund (GIFT City)', true, 'book-word'], ['ETF Shares', true, 'book-word'],
  // shorthands (step 3)
  ['MF', true, 'shorthand'], ['mf', true, 'shorthand'], ['Mf', true, 'shorthand'], ['M.F.', true, 'shorthand'], ['m.f', true, 'shorthand'],
  ['MFs', true, 'shorthand'], ['MF - SIP', true, 'shorthand'], ['MF-SIP', true, 'shorthand'], ['Liquid MF', true, 'shorthand'], ['MF (Debt)', true, 'shorthand'],
  // types (step 3)
  ['Liquid Fund', true, 'type'], ['LIQUID FUND', true, 'type'], ['liquid funds', true, 'type'], ['Debt Fund', true, 'type'], ['Dynamic Bond Fund', true, 'type'],
  ['Gilt Fund', true, 'type'], ['ELSS', true, 'type'], ['elss', true, 'type'], ['FMP', true, 'type'], ['Fixed Maturity Plan', true, 'type'],
  ['Arbitrage Fund', true, 'type'], ['Hybrid Fund', true, 'type'], ['Overnight Fund', true, 'type'], ['Money Market Fund', true, 'type'],
  ['Banking & PSU Fund', true, 'type'], ['Flexi-Cap Fund', true, 'type'], ['Equity Fund', true, 'type'], ['Corporate Bond Fund', true, 'type'],
  ['Balanced Advantage Scheme', true, 'type'],
  // ways of buying and bare fund words: the holding decides (step 4)
  ['SIP', true, 'name-fund-word'], ['sip', true, 'name-fund-word'], ['Equity SIP', true, 'name-fund-word'], ['Systematic Investment Plan', true, 'name-fund-word'],
  ['STP', true, 'name-fund-word'], ['SWP', true, 'name-fund-word'], ['Fund', false, 'way-of-buying'], ['FUNDS', false, 'way-of-buying'], ['Scheme', false, 'way-of-buying'],
  // W-167: a fund with no known type, and a type with no fund word, are decided by the holding too
  ['Infrastructure Fund', false, 'way-of-buying'], ['Liquid', false, 'way-of-buying'], ['Debt', false, 'way-of-buying'],
  // a type word beside a word no list explains: the match decides, never the type word alone
  ['Venture Debt Fund', false, 'way-of-buying'],
  ['Real Estate Debt Fund', false, 'way-of-buying'],
  ['Distressed Debt Fund', false, 'way-of-buying'],
  ['Infrastructure Debt Fund', false, 'way-of-buying'],
  ['Gold Monetisation Scheme', false, 'way-of-buying'],
  ['Gold Deposit Scheme', false, 'way-of-buying'],
  ['Equity Long-Short Fund', false, 'way-of-buying'],
  // the same types with words a label commonly adds
  ['Income Fund', true, 'type'],
  ['Fixed Income Fund', true, 'type'],
  ['Retirement Fund', true, 'type'],
  ['Large & Mid Cap Fund', true, 'type'],
  ['Open-Ended Equity Fund', true, 'type'],
  ['Debt Funds - Direct Growth', true, 'type'],
  ['Solution Oriented Fund', true, 'type'],
  ["Children's Fund", true, 'type'],
  // other kinds (step 2), whatever else they say
  ['AIF Debt Fund', false, 'other-kind'], ['AIF', false, 'other-kind'], ['PMS', false, 'other-kind'], ['PMS Equity Fund', false, 'other-kind'], ['SIF', false, 'other-kind'],
  ['Hedge Fund', false, 'other-kind'], ['Venture Capital Fund', false, 'other-kind'], ['Provident Fund', false, 'other-kind'], ['PPF', false, 'other-kind'],
  ['NPS', false, 'other-kind'], ['Pension Fund', false, 'other-kind'], ['ULIP', false, 'other-kind'], ['Insurance', false, 'other-kind'],
  ['GIFT City Fund', false, 'other-kind'], ['Offshore Fund', false, 'other-kind'], ['Off-shore Fund', false, 'other-kind'], ['Corporate Bonds', false, 'other-kind'],
  ['Bonds', false, 'other-kind'], ['Fixed Deposit', false, 'other-kind'], ['FD', false, 'other-kind'], ['Direct Equity', false, 'other-kind'],
  ['Equity', false, 'other-kind'], ['Shares', false, 'other-kind'], ['MFG Shares', false, 'other-kind'], ['Stock SIP', false, 'other-kind'],
  ['REITs and InvITs', false, 'other-kind'], ['Unlisted Shares', false, 'other-kind'], ['P2P Lending', false, 'other-kind'], ['Sovereign Gold Bond', false, 'other-kind'],
  ['Market Linked Debenture', false, 'other-kind'],
  // no mutual fund word (step 5) and blank (step 1)
  ['Comfort', false, 'no-fund-word'], ['Government Securities', false, 'no-fund-word'],
  ['Cash', false, 'no-fund-word'], ['', false, 'blank'], ['   ', false, 'blank'],
];

describe('W-165: is this holding a mutual fund (the table, answers by hand)', () => {
  test(`${TABLE.length} product texts (at least 60)`, () => assert.ok(TABLE.length >= 60));
  for (const [product, isMf, how] of TABLE) {
    test(`"${product}": ${isMf ? 'a mutual fund' : 'not a mutual fund'} (${how})`, () => {
      const r = readMutualFund(h(product));
      assert.equal(r.isMf, isMf, r.reason);
      assert.equal(r.how, how, r.reason);
      assert.ok(r.reason.length > 0);
    });
  }
  test('every row the holding decides is not a mutual fund for a share\'s name with no match', () => {
    for (const [product, , how] of TABLE) {
      if (how !== 'name-fund-word') continue;
      const r = readMutualFund(h(product, SHARE_NAME));
      assert.equal(r.isMf, false, `${product}: ${r.reason}`);
      assert.match(r.reason, /its name gives no fund word/);
    }
  });
  test('an "other kind" product is not a mutual fund even when it says "Mutual Fund"-like words beside it', () => {
    assert.equal(readMutualFund(h('MF PMS')).isMf, false);
    assert.equal(readMutualFund(h('Liquid Fund - AIF')).isMf, false);
    assert.equal(readMutualFund(h('Insurance MF')).isMf, false);
  });
});

describe('W-165: a way of buying, decided by the holding (D195 (3))', () => {
  test('a SIP of a share: matched in the share data, not a mutual fund, whatever the name says', () => {
    const r = readMutualFund(h('SIP', 'Zeta Invented Fund Services Ltd', ref('EQUITY', 'exact')));
    assert.equal(r.isMf, false);
    assert.match(r.reason, /matched in the share data/);
  });
  test('a SIP of a matched fund: a mutual fund by its match, even without a fund word in its name', () => {
    const r = readMutualFund(h('SIP', 'Zeta Invented Flexi Cap - Regular - Growth', ref('MF', 'exact')));
    assert.deepEqual([r.isMf, r.how], [true, 'matched']);
    assert.equal(readMutualFund(h('SIP', 'Zeta Invented Flexi Cap - Regular - Growth', ref('MF', 'pinned'))).isMf, true);
  });
  test('a proposed (similar-name) match is no evidence (D195 (4)): the name decides', () => {
    assert.equal(readMutualFund(h('SIP', 'Zeta Invented Flexi Cap - Regular - Growth', ref('MF', 'proposed'))).isMf, false);
    assert.equal(readMutualFund(h('SIP', FUND_NAME, ref('MF', 'proposed'))).how, 'name-fund-word');
  });
  test('a SIP of an unmatched name with a fund word: a mutual fund (no returns)', () => {
    const r = readMutualFund(h('SIP', 'Zeta Invented Small Cap Fund', ref('EQUITY', 'unmatched', undefined as never)));
    assert.deepEqual([r.isMf, r.how], [true, 'name-fund-word']);
  });
  test('a fund word in a name that names another kind does not count', () => {
    assert.equal(readMutualFund(h('SIP', 'Zeta Invented PMS Fund')).isMf, false);
    assert.equal(readMutualFund(h('Fund', 'Zeta Invented AIF Fund II')).isMf, false);
    // an open label needs the match: an unmatched real estate or infrastructure fund is usually an AIF, and "Fund" in its name says nothing
    for (const p of ['Real Estate Fund', 'Infrastructure Fund', 'Debt', 'Fund']) assert.equal(readMutualFund(h(p, 'Zeta Invented Real Estate Fund')).isMf, false, p);
    assert.equal(readMutualFund(h('SIP', 'Zeta Invented Value Fund')).isMf, true);
    assert.equal(readMutualFund(h('Scheme', 'Zeta Invented Pension Scheme')).isMf, false);
  });
  test('a type product needs no match and ignores the name', () => {
    assert.equal(readMutualFund(h('Liquid Fund', SHARE_NAME, ref('EQUITY', 'exact'))).isMf, true);
  });
});

describe('W-165: the tax class reads the product\'s own type where the category is blank (D195 (5)); the rules are unchanged', () => {
  const tax = (product: string, name: string, category: string | null, asset: string | null) =>
    classifyHolding({ product, instrumentName: name, categoryLabel: category, assetLabel: asset, assetClass: asset as never });
  test('"Liquid Fund", no category, tagged Equity: a debt mutual fund, never an equity fund', () => {
    assert.equal(tax('Liquid Fund', 'Zeta Invented Cash Fund - Growth', null, 'Equity').inst, INST.debtMf);
    assert.equal(tax('Liquid MF', 'Zeta Invented Cash Fund - Growth', '', 'Equity').inst, INST.debtMf);
  });
  test('"Arbitrage Fund", no category: as an arbitrage category (the usual bucket)', () => {
    const r = tax('Arbitrage Fund', 'Zeta Invented Hedged Fund', null, 'Debt');
    assert.deepEqual([r.inst, r.usual], [INST.equityMf, true]);
  });
  test('"Hybrid Fund", no category: the hybrid reason; "ELSS": ELSS; "FMP", "Gilt Fund", "Debt Fund": debt', () => {
    assert.equal(tax('Hybrid Fund', 'Zeta Invented Plus Fund', null, 'Hybrid').why, TAX_WHY.hybrid);
    assert.equal(tax('ELSS', 'Zeta Invented Saver', null, 'Equity').inst, INST.elss);
    for (const p of ['FMP', 'Gilt Fund', 'Debt Fund']) assert.equal(tax(p, 'Zeta Invented Series 9', null, null).inst, INST.debtMf, p);
  });
  test('"Income Fund" and "Fixed Income Fund": debt, never an equity fund; "Retirement Fund" and "Children\'s Fund": the solution-oriented reason', () => {
    for (const p of ['Income Fund', 'Fixed Income Fund']) assert.equal(tax(p, 'Zeta Invented Plus', null, null).inst, INST.debtMf, p);
    for (const p of ['Retirement Fund', "Children's Fund"]) assert.equal(tax(p, 'Zeta Invented Plus', null, null).why, TAX_WHY.solution, p);
  });
  test('a SIP of a share matched in the share data is taxed as that share; a proposed match or a fund is not', () => {
    const sip = (product: string, instrument: InstrumentRef) => classifyHolding({ product, instrumentName: SHARE_NAME, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', instrument });
    for (const p of ['SIP', 'Equity SIP', 'Stock SIP']) assert.equal(sip(p, ref('EQUITY', 'exact')).inst, INST.listedShares, p);
    assert.equal(sip('SIP', ref('MF', 'exact')).inst, INST.equityMf);
    assert.notEqual(sip('PMS', ref('EQUITY', 'exact')).inst, INST.listedShares);
  });
  test('a category that is given always wins', () => {
    assert.equal(tax('Liquid Fund', 'Zeta Invented Cash Fund', 'Flexi Cap Fund', 'Equity').inst, INST.equityMf);
    assert.equal(tax('MF', 'Zeta Invented Cash Fund', 'Liquid Fund', 'Equity').inst, INST.debtMf);
  });
  test('"MF" is taxed as "Mutual Funds" is; a SIP of a share and a hedge fund keep "no row"', () => {
    for (const cat of [null, 'Flexi Cap Fund', 'Liquid Fund', 'Balanced Advantage Fund', 'ELSS']) {
      assert.deepEqual(tax('MF', FUND_NAME, cat, 'Equity'), tax('Mutual Funds', FUND_NAME, cat, 'Equity'), String(cat));
    }
    assert.equal(tax('SIP', SHARE_NAME, null, 'Equity').why, TAX_WHY.none);
    assert.equal(tax('Hedge Fund', 'Zeta Invented Hedge', null, 'Equity').why, TAX_WHY.none);
  });
  test('a product recognised today is read as today: "Mutual Funds" with no category does not read its product as one', () => {
    assert.equal(tax('Mutual Funds', 'Zeta Invented Cash Fund', null, 'Equity').inst, INST.equityMf);
  });
});

describe('W-167: the labels the reader left open are decided by the same match rule', () => {
  test('"Infrastructure Fund", "Liquid" and a bare "Fund": a fund by an exact or pinned match, whatever the name says', () => {
    for (const p of ['Infrastructure Fund', 'Liquid', 'Fund']) {
      assert.deepEqual([readMutualFund(h(p, 'Zeta Invented Growth Plan', ref('MF', 'exact'))).how, readMutualFund(h(p, 'Zeta Invented Growth Plan', ref('MF', 'pinned'))).isMf], ['matched', true], p);
      assert.equal(readMutualFund(h(p, SHARE_NAME)).isMf, false, p);
      assert.equal(readMutualFund(h(p, SHARE_NAME, ref('EQUITY', 'exact'))).isMf, false, p);
    }
  });
  test('a matched fund whose name says pension or retirement counts; unmatched, such a name does not', () => {
    for (const n of ['Zeta Invented Retirement Benefit Pension Fund', 'Zeta Invented Pension Scheme']) {
      for (const p of ['SIP', 'Fund', 'Infrastructure Fund', 'Liquid']) {
        assert.deepEqual([readMutualFund(h(p, n, ref('MF', 'exact'))).isMf, readMutualFund(h(p, n)).isMf], [true, false], `${p} / ${n}`);
      }
    }
    assert.equal(readMutualFund(h('SIP', 'Zeta Invented Retirement Savings Fund')).isMf, true);
  });
  test('a label that names another kind never counts, matched or not', () => {
    for (const p of ['PMS', 'AIF', 'Bonds', 'Pension Fund', 'Hedge Fund', 'Stock SIP', 'Infrastructure Fund - AIF', 'Liquid PMS', 'Specialised Investment Fund',
      'Specialized Investment Fund', 'Alternative Investment Fund', 'Private Equity Fund', 'Portfolio Management Services']) {
      assert.equal(readMutualFund(h(p, FUND_NAME, ref('MF', 'exact'))).isMf, false, p);
    }
  });
});
