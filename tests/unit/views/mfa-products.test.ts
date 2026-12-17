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

test('a part-name match of another category is refused, but not the same fund under another option (W184-7)', () => {
  const rec = (cat: string, beta: number) => ({ cat, beta }) as never;
  const match = riskMatcher({ 'UTI Nifty 50 Index Fund-Reg(IDCW)': rec('Thematic/Sectoral', 0.9), 'UTI Nifty 50 ETF': rec('Thematic/Sectoral', 1), 'Omega Banking Fund-Reg(G)': rec('Thematic/Sectoral', 1.2) } as never);
  assert.equal(match('UTI Nifty 50 Index Fund-Reg(G)', 'Index')?.beta, 0.9);
  assert.equal(match('UTI Nifty 500 Index Fund-Reg(G)', 'Index'), null, 'another index: its number differs');
  assert.equal(match('Omega Banking and PSU Debt Fund-Reg(G)', 'Debt'), null, 'another fund of the house');
});
