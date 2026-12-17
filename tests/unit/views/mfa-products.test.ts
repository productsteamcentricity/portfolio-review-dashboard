// covers: E-46 U-32
// W-181: which holdings the MF Analysis takes, by the product as the base file writes it: the live page's two words ("mutual",
// "MF"), every spelling the one mutual fund reader knows (D195), and not an ETF, an index fund or a fund of funds (as live).
import { riskMatcher } from '../../../app/src/engine/mf-analysis.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import { isEquityMf } from '../../../app/src/engine/mf-analysis.ts';

const takes = (product: string, cat = 'Flexi Cap Fund', assetClass = 'Equity'): boolean =>
  isEquityMf({ instrumentName: 'Invented Flexi Cap Fund-Reg(G)', categoryLabel: cat, assetClass, productLabel: product, product, instrument: null } as unknown as Holding);

test('MF Analysis: the products it takes', () => {
  for (const p of ['Mutual Funds', 'Mutual Fund', 'MF', 'MFs', 'M.F.', 'SIP', 'Mutual Fund (ETF)']) assert.equal(takes(p), true, p);
  for (const p of ['ETF', 'Index Fund', 'Fund of Funds', 'PMS', 'AIF', 'Direct Equity', '']) assert.equal(takes(p), false, p);
  assert.equal(takes('Mutual Funds', 'Liquid Fund'), false, 'a non-equity category');
  assert.equal(takes('Mutual Funds', 'Flexi Cap Fund', 'Debt'), false, 'another asset class');
});

test("the risk record is the fund's own, whatever its option or spelling, never one that shares part of the name (W184-7, D231)", () => {
  const rec = (beta: number) => ({ cat: 'Flexi Cap', beta }) as never;
  const match = riskMatcher({
    'UTI Nifty 50 Index Fund-Reg(IDCW)': rec(0.9), 'UTI Nifty 50 ETF': rec(1), 'Omega Banking Fund-Reg(G)': rec(1.2), 'JM ELSS Tax Saver Fund(G)': rec(1.1),
    'Omega Midcap Fund-Direct(G)': rec(0.7), 'Omega Midcap Fund(G)': rec(0.8), 'Omega Large and Mid Cap Fund-Reg(G)': rec(1.3), 'Omega Focused Equity Fund(G)': rec(1.4), 'Omega Pru Value Fund(G)': rec(0.6), 'Omega Quality Fund-Direct(G)': rec(0.5),
  } as never);
  assert.equal(match('UTI Nifty 50 Index Fund-Reg(G)')?.beta, 0.9, 'another option of the same plan');
  assert.equal(match('Omega Mid Cap Fund-Reg(G)')?.beta, 0.8, 'the cap spelled in two words, the regular plan');
  assert.equal(match('Omega Mid Cap Fund-Direct(IDCW)')?.beta, 0.7, 'the direct plan');
  for (const n of ['Omega Mid-Cap Opportunities Fund - Growth', 'Omega Midcap Fund Gr', 'Omega Midcap Fund Reg Gr', 'Omega Mid Cap Fund - Regular Plan - IDCW Payout']) assert.equal(match(n)?.beta, 0.8, n);
  assert.equal(match('JM ELSS Fund - Regular Plan - Growth')?.beta, 1.1, 'the house has one tax-saving fund');
  assert.equal(match('Omega Prudential Value Fund - Growth')?.beta, 0.6, 'Prudential and Pru');
  assert.equal(match('Omega Quality Fund-Reg(G)'), null, 'only the direct plan has a record');
  assert.equal(match('Omega Large & Mid Cap Fund-Reg(G)')?.beta, 1.3);
  assert.equal(match('Omega Focused Fund(G)')?.beta, 1.4);
  for (const n of ['UTI Nifty 500 Index Fund-Reg(G)', 'Omega Banking and PSU Debt Fund-Reg(G)', 'Tata ELSS-Tax Saver Fund-Reg(G)', 'Omega Retirement Fund-Reg(G)', '', 'Fund']) assert.equal(match(n), null, n);
});
