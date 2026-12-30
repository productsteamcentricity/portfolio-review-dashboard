// covers: E-23
// CR-0064 (D463): the fund house of a bought fund: from the loaded file, else from the scheme's name, else not known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boughtHouse, HOUSE_PREFIXES, houseInName } from '../../../app/src/engine/match/fund-house.ts';
import { AMC_DISPLAY, amcKey } from '../../../app/src/engine/match/amc.ts';

const names = (block: string): string[] => Object.keys(JSON.parse(readFileSync(new URL(`../../../data/refdata/${block}.json`, import.meta.url), 'utf8')) as object);
const row = (instrumentName: string, amcLabel: string | null, product = 'Mutual Funds') => ({ instrumentName, amcLabel, product });

test('every scheme of the lists begins with a house of the table, but the ones named after an index or a mandate', () => {
  const none = [...names('MF_PERF'), ...names('MF_PERF_DIRECT')].filter((x) => houseInName(x) === null);
  const index = /^(?:Average|BHARAT Bond|BSE|Bharat 22|CPSE ETF|Hang Seng|NIFTY|NYSE|Nasdaq-100|S&P 500|Taiwan)\b/i;
  assert.deepEqual(none.filter((x) => !index.test(x)), []);
  assert.ok(none.length > 0 && none.length < 80, `${none.length} without a house`);
});

test('each prefix is of use, and a house has one key whichever prefix gives it', () => {
  const all = [...names('MF_PERF'), ...names('MF_PERF_DIRECT')];
  const spare = HOUSE_PREFIXES.filter(([p]) => !all.some((x) => x.toLowerCase().startsWith(p.toLowerCase()))).map(([p]) => p);
  assert.deepEqual(spare, ['Aditya Birla Sun Life', 'Canara Robeco', 'ICICI Prudential', 'WhiteOak Capital'], 'the full names, as a file may write them');
  for (const [p, house] of HOUSE_PREFIXES) assert.notEqual(amcKey(house), '', p);
  const display = new Set(AMC_DISPLAY.values());
  for (const [p, house] of HOUSE_PREFIXES) if (AMC_DISPLAY.has(amcKey(house))) assert.ok(display.has(house), `${p}: ${house} is the name the app prints`);
});

test('the longest prefix wins, a whole word at a time', () => {
  assert.equal(houseInName('Quantum Value Fund-Reg(G)'), 'Quantum');
  assert.equal(houseInName('Quant Small Cap Fund(G)'), 'Quant');
  assert.equal(houseInName('ICICI Pru Bluechip Fund(G)-Direct Plan'), 'ICICI Prudential');
  for (const x of ['Unionised Sample Fund', 'Sample HDFC Fund', 'BHARAT Bond FOF - April 2030-Reg(G)', '']) assert.equal(houseInName(x), null, x);
});

test('the file first, whatever the plan; then the name, as the file spells the house; two houses are not known', () => {
  const buy = 'Axis Large Cap Fund(G)-Direct Plan';
  assert.deepEqual(boughtHouse(buy, [row('Axis Large Cap Fund-Reg(G)', 'Axis Mutual Fund')]), { label: 'Axis Mutual Fund', by: 'file' });
  assert.deepEqual(boughtHouse(buy, [row('Axis Small Cap Fund-Reg(G)', 'Axis MF')]), { label: 'Axis MF', by: 'name' });
  assert.deepEqual(boughtHouse(buy, [row('Axis Large Cap Fund-Reg(G)', null)]), { label: 'Axis', by: 'name' });
  assert.deepEqual(boughtHouse(buy, []), { label: 'Axis', by: 'name' });
  assert.equal(boughtHouse(buy, [row('Axis Large Cap Fund-Reg(G)', 'Axis'), row('Axis Large Cap Fund-Reg(G)', 'HDFC')]), null, 'the file names two');
  assert.equal(boughtHouse(buy, [row('Axis Small Cap Fund-Reg(G)', 'Axis'), row('Axis Midcap Fund-Reg(G)', 'HDFC')]), null, 'the file gives the prefix to two');
  assert.equal(boughtHouse('Sample Index Fund(G)', []), null);
});

test('a share, a bond or a portfolio service names no fund house', () => {
  const buy = 'HDFC Flexi Cap Fund(G)', bank = (amc: string) => row('HDFC Bank Ltd.', amc, 'Direct Equity'), fund = row('HDFC Mid Cap Fund-Reg(G)', 'HDFC Mutual Fund');
  for (const amc of ['Direct Equity', 'HDFC Bank']) {
    assert.deepEqual(boughtHouse(buy, [bank(amc)]), { label: 'HDFC', by: 'name' }, amc);
    assert.deepEqual(boughtHouse(buy, [bank(amc), fund]), { label: 'HDFC Mutual Fund', by: 'name' }, amc);
  }
  assert.deepEqual(boughtHouse('ICICI Pru Large Cap Fund(G)', [row('ICICI Prudential PMS Growth Leaders', 'ICICI Prudential PMS', 'PMS'), row('ICICI Pru Multi Cap Fund(G)', 'ICICI Prudential')]), { label: 'ICICI Prudential', by: 'name' });
});
