// covers: E-15 U-35 DA-12
// Which holdings a plan buys and sells in whole units (engine/match/exchange-traded.ts; D487, CR-0070): the class the matcher gives, on a
// synthetic base file read and matched as the page does, against the committed reference data. Two real public names, an ETF and a fund;
// a name no longer in today's data is reported, not failed.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { tradesOnExchange } from '../../../app/src/engine/match/exchange-traded.ts';
import { unitStep } from '../../../app/src/engine/plan-units.ts';
import { bookHoldings, bookRow } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const ETF = 'Nippon India ETF Nifty 50 BeES', FUND = 'HDFC Flexi Cap Fund(G)';
/** product of the file, name of the holding, whole units?, why. */
const CASES: ReadonlyArray<[product: string, name: string, whole: boolean, why: string]> = [
  ['Direct Equity', 'Synthetic Traders Ltd.', true, 'a share the reference data does not know is a share'],
  ['Unlisted-Direct', 'Synthetic Tech Pvt Ltd', true, 'an unlisted share too: nobody sells a part of one'],
  ['Bonds', 'Synthetic Finance 9.10% 2029', true, 'a rupee bond'],
  ['NCD', 'Synthetic Power 8.75% 2031', true, 'a debenture'],
  ['REITs', 'Synthetic Office Parks', true, 'a REIT'],
  ['InvIT', 'Synthetic Highways Trust', true, 'an InvIT'],
  ['ETF', 'Synthetic Nifty 50 ETF', true, 'an ETF by the product of the file'],
  ['Gold ETF', 'Synthetic Gold', true, 'an ETF by the product of the file, whatever the name'],
  ['Exchange Traded Funds', 'Synthetic Silver', true, 'the product in words'],
  ['ETF', 'Synthetic Gold ETF Fund of Fund', false, 'the fund of funds that holds an ETF is bought from the fund house'],
  ['Mutual Funds', 'Synthetic Nifty 50 ETF', false, 'an ETF by its name alone is not known to be one'],
  ['ETF', FUND, false, 'matched to a fund that is no ETF: the record decides'],
  ['Mutual Funds', FUND, false, 'a mutual fund'],
  ['Mutual Funds', 'Synthetic Unknown Opportunities Fund', false, 'a fund without a match'],
  ['Fixed Deposit', 'Synthetic Bank Fixed Deposit 2027', false, 'a deposit shares the class of a REIT and is none'],
  ['GIFT City Funds', 'Synthetic Global Fund', false, 'a GIFT City fund'],
  ['P2P', 'Synthetic Lending', false, 'a loan'],
  ['PMS', 'Synthetic Growth', false, 'a portfolio service'],
  ['AIF', 'Synthetic Opportunities', false, 'an alternative fund'],
  ['Sovereign Gold Bonds', 'Synthetic SGB 2030', false, 'a limit, as it stands: the class table reads it as a mutual fund, not as a bond'],
];

describe('D487: what trades on an exchange, by the class the matcher gives', () => {
  const xlsx = loadSheetJS();
  const known = (name: string): boolean => refdataBlock('MF_PERF')[name] !== undefined;
  test('each product of a base file', (t) => {
    const cases = CASES.filter(([, name]) => name !== FUND || known(FUND));
    if (cases.length < CASES.length) t.diagnostic('REPORT ONLY: the fund left MF_PERF');
    const holdings = bookHoldings(xlsx, cases.map(([product, name], i) => bookRow({ name, product, asset: 'Equity', mv: 100000 + i, folio: `X-${i}` })));
    assert.equal(holdings.length, cases.length);
    cases.forEach(([product, name, whole, why], i) => {
      const h = holdings[i]!;
      assert.deepEqual([h.instrumentName, tradesOnExchange(h), unitStep(h)], [name, whole, whole ? 1 : 0.001], `${product}, ${name}: ${why}`);
    });
  });
  test('an ETF filed as a mutual fund is one by the record it is matched to', (t) => {
    if (!known(ETF)) { t.diagnostic('REPORT ONLY: the ETF left MF_PERF'); return; }
    const [h] = bookHoldings(xlsx, [bookRow({ name: ETF, product: 'Mutual Funds', asset: 'Equity', mv: 100000 })]);
    assert.deepEqual([h!.instrument?.productClass, h!.instrument?.vendorKey, tradesOnExchange(h!)], ['MF', ETF, true]);
    // a match only proposed does not say so: then the product of the file decides
    const proposed = { ...h!, instrument: { ...h!.instrument!, resolution: { ...h!.instrument!.resolution, confidence: 'proposed' as const } } };
    assert.deepEqual([tradesOnExchange(proposed), tradesOnExchange({ ...proposed, product: 'ETF' })], [false, true]);
  });
  test('without a class it is not known, and not known is no', () => {
    assert.deepEqual([tradesOnExchange({}), tradesOnExchange({ instrument: null, product: 'ETF', instrumentName: 'Synthetic Nifty 50 ETF' })], [false, false]);
  });
});
