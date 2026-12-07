// covers: E-131 Q-30 G-4 M5b
// Index overlap and active share through index-fund proxies (app/src/engine/lookthrough/index-proxy.ts), against figures
// worked out by hand below. Synthetic names and weights; the one test on the embedded data prints which fund the rule
// picks for each index (a result, not a pin of a vendor value).
//
//   Known answer 1: book equity A 40, B 35, C 25; proxy A 10, B 50, D 40 -> min 10 + 35 + 0 = 45 overlap, 55 active share.
//   Known answer 2: a fund equal to its proxy -> overlap 100, active share 0.
//   Known answer 3: one company under two names the stock reference joins counts once (proxy: "Alpha Bank Ltd." 6 and
//     "ALPHA BANK" 4 -> one key at 10; book Alpha 40 -> min(40, 10) = 10).
//   Fund and sleeve (tests/helpers/lookthrough-world.ts): Papa (1 cr) lists HDFC Bank 30 (two lines of one ISIN), Infosys 20,
//     Cummins India 10; Quebec (3 cr) Infosys 25, Cummins Inc 12 (overseas, its own key), HDFC Bank 10, Nil Weight 1.
//     Proxy HDFC 20, Infosys 30, other 50: Papa overlap 20 + 20 = 40 (active 60).
//     Sleeve of both (equity exposure 4): HDFC 0.6, Infosys 0.95, Cummins India 0.1, Cummins Inc 0.36, Nil 0.03 -> 15, 23.75,
//     2.5, 9, 0.75; against proxy HDFC 20, Infosys 20, Cummins India 5: 15 + 20 + 2.5 = 37.5 (active 62.5).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PresentValue, Value } from '../../../app/src/model/value.ts';
import type { EquityLookthrough } from '../../../app/src/model/lookthrough.ts';
import { present } from '../../../app/src/engine/value.ts';
import { bookRow, committedLookthroughSources } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import {
  activeShareRows, candidatesFor, chooseProxy, compareToProxy, indexOverlap, INDEX_NAMES, INDEX_PROXY_RULE_VERSION, minSum,
  namesIndexOnly, NO_PROXY_REASON, proxiesOf, proxyHoldingsOf, proxyOf, scaledProxyWeights, scopeWeights, type IndexProxy, type ProxyHoldings,
} from '../../../app/src/engine/lookthrough/index-proxy.ts';
import config from '../../../app/src/config/index-proxies.json' with { type: 'json' };
import { STATUS } from '../../../app/src/model/status.ts';
import { pctText } from '../../../app/src/observations/rules/div-08.ts';

const val = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as PresentValue<number>).v; };
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} vs ${b}`);
const day = present(20757, 'date', { sources: ['VINTAGE'], method: 'test' });

/** A proxy built by hand: weights as a share of its own equity, all keyed. */
function proxyWith(weights: Record<string, number>, keyedShare = 1): IndexProxy {
  const w = new Map(Object.entries(weights));
  const holdings: ProxyHoldings = { weights: w, keyedPct: [...w.values()].reduce((s, x) => s + x, 0), keyedShare };
  return { index: 'Nifty 500', choice: { kind: 'proxy', index: 'Nifty 500', fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 1, ruleVersion: 1 }, holdings, asOn: day, footnote: 'test proxy' };
}
const line = (key: string, pct: number) => ({ key, label: key, kind: 'component' as const, cr: present(pct, 'cr', { sources: [], method: 't' }), pct: present(pct, 'pct', { sources: [], method: 't' }) });
const equityOf = (lines: Array<[string, number]>, coverage = 1): Pick<EquityLookthrough, 'companies' | 'coverage'> => ({
  companies: { lines: [...lines.map(([k, p]) => line(k, p))] },
  coverage: { share: present(coverage, 'ratio', { sources: [], method: 't' }) },
} as unknown as Pick<EquityLookthrough, 'companies' | 'coverage'>);

describe('the figures: Σ min of the two weights', () => {
  test('known answer 1: A 40, B 35, C 25 against A 10, B 50, D 40 = 45.00% overlap, 55.00% active share', () => {
    const r = indexOverlap(equityOf([['A', 40], ['B', 35], ['C', 25]]), proxyWith({ A: 10, B: 50, D: 40 }));
    near(val(r.overlap), 45, 'overlap');
    near(val(r.activeShare), 55, 'active share');
    assert.equal(r.commonCompanies, 2);
    assert.equal((r.overlap as PresentValue<number>).coverage, undefined, 'whole coverage carries none');
  });

  test('known answer 2: a book equal to its proxy has active share 0', () => {
    const r = indexOverlap(equityOf([['A', 60], ['B', 40]]), proxyWith({ A: 60, B: 40 }));
    near(val(r.overlap), 100, 'overlap');
    assert.equal(val(r.activeShare), 0);
  });

  test('not re-based: a side listing 96 of its equity has 96 to share', () => {
    const r = indexOverlap(equityOf([['A', 96]]), proxyWith({ A: 100 }));
    near(val(r.overlap), 96, 'overlap');
  });

  test('not rounded inside the engine', () => {
    const r = indexOverlap(equityOf([['A', 33.3333333], ['B', 10], ['C', 50]]), proxyWith({ A: 50, B: 0.1234567 }));
    near(val(r.overlap), 33.3333333 + 0.1234567, 'overlap');
  });

  test('a rest line, a line of 0 or below and a company missing on a side add 0', () => {
    const eq = equityOf([['A', 50], ['Z', 0], ['N', -4]]);
    (eq.companies.lines as unknown[]).push({ key: 'rest:not-itemised', label: 'rest', kind: 'not-itemised', cr: present(1, 'cr', { sources: [], method: 't' }), pct: present(50, 'pct', { sources: [], method: 't' }) });
    const r = indexOverlap(eq, proxyWith({ A: 20, Z: 5, N: 5, Q: 70 }));
    near(val(r.overlap), 20, 'overlap');
    assert.deepEqual([...scopeWeights(eq)], [['A', 50]]);
  });

  test('an overlap above 100 by more than the source\'s listing, or a broken weight, is a bug and throws', () => {
    assert.throws(() => minSum(new Map([['A', 60], ['B', 60]]), new Map([['A', 60], ['B', 60]])), RangeError);
    assert.throws(() => minSum(new Map([['A', Infinity]]), new Map([['A', Infinity]])), RangeError);
  });

  test('a proxy listing a little over 100 (KI-350) is scaled down to add to 100 and the method says so (the owner\'s ruling of 7 Dec 2026)', () => {
    const r = indexOverlap(equityOf([['A', 60], ['B', 40.04]]), proxyWith({ A: 60, B: 40.04 }));
    assert.equal(val(r.overlap), 100);
    assert.equal(val(r.activeShare), 0);
    const method = (r.overlap as PresentValue<number>).prov.method;
    assert.match(method, /the proxy list adds to 100\.0400% \(a listing over 100, KI-350\), so its weights are scaled down to add to 100 \(the owner's ruling of 7 Dec 2026; the 1-point width is a default awaiting the owner\)/);
    assert.doesNotMatch(method, /capped|in common/);
  });

  test('a sum over 100 by float noise is 100, said nowhere; minSum keeps its cap for a direct caller', () => {
    assert.deepEqual(minSum(new Map([['A', 100.0000000000001]]), new Map([['A', 100.0000000000001]])), { sum: 100, common: 1, cappedFrom: null });
    assert.deepEqual(minSum(new Map([['A', 100.5]]), new Map([['A', 100.5]])), { sum: 100, common: 1, cappedFrom: 100.5 });
  });

  test('known answer 3: one company under two names the stock reference joins counts once', () => {
    const stocks = buildStockIndex({ 'alpha bank': { isin: 'INE000A01010', n: 'Alpha Bank Ltd.' } });
    const rec = { mcap: { 'Large Cap': 100 }, stocks: [['Alpha Bank Ltd.', 6, 'Large Cap'], ['ALPHA BANK', 4, 'Large Cap'], ['TREPS', 3], ['Others', 2], ['Beta Ltd.', 85]] };
    const h = proxyHoldingsOf(rec, stocks)!;
    assert.equal(h.weights.size, 2, 'Alpha Bank once, Beta once');
    near(h.weights.get('isin:INE000A01010')!, 10, 'Alpha');
    near(h.keyedShare, 95 / 100, 'keyed share: 100 given of 100 listed lines, TREPS 3 and Others 2 name no company -> 95/100');
    const r = compareToProxy(new Map([['isin:INE000A01010', 40], ['name:rest', 60]]), 1, { ...proxyWith({}), holdings: h }, 'test');
    near(val(r.overlap), 10, 'min(40, 10) once');
    assert.equal(r.commonCompanies, 1);
  });

  test('a proxy record with no company, or no equity, gives no holdings', () => {
    assert.equal(proxyHoldingsOf({ mcap: { 'Large Cap': 100 }, stocks: [['TREPS', 6], ['Others', 94]] }, buildStockIndex(null)), null);
    assert.equal(proxyHoldingsOf({ mcap: {}, stocks: [['A Ltd.', 6]] }, buildStockIndex(null)), null);
    assert.equal(proxyHoldingsOf(undefined, buildStockIndex(null)), null);
  });
});

describe('coverage, and never a guessed figure', () => {
  test('coverage is the lower of the book\'s and the proxy record\'s keyed share', () => {
    const r = indexOverlap(equityOf([['A', 100]], 0.8), proxyWith({ A: 50 }, 0.9));
    assert.equal((r.overlap as PresentValue<number>).coverage, 0.8);
    assert.equal((r.activeShare as PresentValue<number>).coverage, 0.8);
    const r2 = indexOverlap(equityOf([['A', 100]], 0.95), proxyWith({ A: 50 }, 0.9));
    assert.equal((r2.overlap as PresentValue<number>).coverage, 0.9);
  });

  test('below coverage_silent (0.5) the figures are not available, with the reason', () => {
    const r = indexOverlap(equityOf([['A', 100]], 0.4), proxyWith({ A: 50 }));
    assert.equal(r.overlap.kind, 'missing');
    assert.equal(r.activeShare.kind, 'missing');
    assert.match((r.overlap as { reason: string }).reason, /below coverage_silent 0\.5/);
    assert.equal(indexOverlap(equityOf([['A', 100]], 0.5), proxyWith({ A: 50 })).overlap.kind, 'value', 'at the bar is shown');
  });

  test('no proxy, no company list, no book company, or an unknown coverage: not available, never 0', () => {
    const none = { ...proxyWith({}), choice: chooseProxy('Nifty 500', []), holdings: null };
    for (const r of [indexOverlap(equityOf([['A', 50]]), none), indexOverlap(equityOf([]), proxyWith({ A: 1 })),
      indexOverlap(equityOf([['A', 50]]), { ...proxyWith({ A: 1 }), holdings: null })]) {
      assert.equal(r.overlap.kind, 'missing');
      assert.equal(r.activeShare.kind, 'missing');
    }
    assert.match((indexOverlap(equityOf([['A', 50]]), none).overlap as { reason: string }).reason, new RegExp(NO_PROXY_REASON));
    const unknown = { ...equityOf([['A', 50]]), coverage: { share: { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'no holding belongs' } } } as unknown as Pick<EquityLookthrough, 'companies' | 'coverage'>;
    assert.equal(indexOverlap(unknown, proxyWith({ A: 50 })).overlap.kind, 'missing');
  });

  test('a proxy older than the look-through date is used, with the gap in the method', () => {
    const r = compareToProxy(new Map([['A', 50]]), 1, proxyWith({ A: 50 }), 'test', { bookAsOn: 20787 });
    assert.equal(val(r.overlap), 50);
    assert.match((r.overlap as PresentValue<number>).prov.method, /older than the look-through date by 30 day/);
  });
});

describe('the proxy rule', () => {
  const eq = (name: string, aum: number | null) => [name, aum] as const;
  const pick = (index: string, rows: ReadonlyArray<readonly [string, number | null]>) => {
    const equity = Object.fromEntries(rows.map(([n]) => [n, {}]));
    const mfPerf = Object.fromEntries(rows.map(([n, a]) => [n, { aum: a }]));
    return chooseProxy(index, candidatesFor(index, equity, mfPerf));
  };

  test('the config holds only the index names and the rule\'s version', () => {
    assert.deepEqual(Object.keys(config).sort(), ['indexes', 'ruleVersion', 'status']);
    assert.deepEqual(config.indexes, ['Nifty 50', 'Nifty 100', 'Nifty 500', 'Nifty Midcap 150', 'Nifty Smallcap 250', 'Nifty LargeMidcap 250']);
    assert.equal(INDEX_PROXY_RULE_VERSION, 1);
    assert.deepEqual([...INDEX_NAMES], config.indexes);
    assert.doesNotMatch(JSON.stringify(config), /[0-9]{4,}|constituent|weight/i);
  });

  test('a name holds the index as whole words and adds nothing but fund words', () => {
    const yes = ['Alpha Nifty 50 Index Fund-Reg(G)', 'Alpha NIFTY 50 ETF', 'Alpha Nifty50 Index Fund(G)', 'Alpha Nifty 50 Index Fund-Reg(IDCW)'];
    const no = ['Alpha Nifty 500 Index Fund-Reg(G)', 'Alpha Nifty 50 Equal Weight Index Fund-Reg(G)', 'Alpha Nifty Next 50 Index Fund-Reg(G)',
      'Alpha Nifty500 Momentum 50 Index Fund-Reg(G)', 'Alpha Nifty 50 Arbitrage Fund-Reg(G)', 'Alpha Nifty 50 Value 20 Index Fund-Reg(G)', 'Alpha Flexi Cap Fund-Reg(G)', 'Alpha Nifty 50 Fund-Reg(G)'];
    for (const n of yes) assert.ok(namesIndexOnly(n, 'Nifty 50'), n);
    for (const n of no) assert.ok(!namesIndexOnly(n, 'Nifty 50'), n);
    assert.ok(namesIndexOnly('Alpha NIFTY Large Mid Cap 250 Index Fund-Reg(G)', 'Nifty LargeMidcap 250'));
    assert.ok(namesIndexOnly('Alpha Nifty LargeMidcap 250 ETF', 'Nifty LargeMidcap 250'));
    assert.ok(!namesIndexOnly('Alpha Nifty Midcap150 Quality 50 Index Fund-Reg(G)', 'Nifty Midcap 150'));
    assert.ok(namesIndexOnly('Alpha Nifty Midcap150 Index Fund-Reg(G)', 'Nifty Midcap 150'));
    assert.ok(!namesIndexOnly('Alpha Nifty 1000 Index Fund-Reg(G)', 'Nifty 100'));
  });

  test('the largest AUM wins, among Regular growth plans and ETFs; Direct plans and dividend options are out', () => {
    const c = pick('Nifty 50', [eq('Alpha Nifty 50 Index Fund-Reg(G)', 100), eq('Beta Nifty 50 ETF', 300), eq('Gamma Nifty 50 Index Fund(G)-Direct Plan', 900),
      eq('Delta Nifty 50 Index Fund-Reg(IDCW)', 800), eq('Eps Nifty 500 Index Fund-Reg(G)', 5000), eq('Zeta Nifty 50 Equal Weight ETF', 7000)]);
    assert.equal(c.kind, 'proxy');
    assert.equal(c.kind === 'proxy' && c.fundKey, 'Beta Nifty 50 ETF');
    assert.equal(c.candidates, 2);
  });

  test('none, or a tie for the largest, is no proxy; an AUM not given cannot rank; never the nearest index', () => {
    for (const c of [pick('Nifty 50', []), pick('Nifty 50', [eq('Alpha Nifty 500 Index Fund-Reg(G)', 100)]),
      pick('Nifty 50', [eq('A Nifty 50 ETF', 100), eq('B Nifty 50 ETF', 100), eq('C Nifty 50 ETF', 40)]), pick('Nifty 50', [eq('A Nifty 50 ETF', null)])]) {
      assert.equal(c.kind, 'none');
      assert.match(c.kind === 'none' ? c.reason : '', new RegExp(NO_PROXY_REASON));
    }
    const c = pick('Nifty 50', [eq('A Nifty 50 ETF', null), eq('B Nifty 50 ETF', 5)]);
    assert.equal(c.kind === 'proxy' && c.fundKey, 'B Nifty 50 ETF');
    const tieBelow = pick('Nifty 50', [eq('A Nifty 50 ETF', 100), eq('B Nifty 50 ETF', 40), eq('C Nifty 50 ETF', 40)]);
    assert.equal(tieBelow.kind, 'proxy', 'a tie below the largest does not matter');
  });

  test('proxyOf names the fund, the date and the default; a missing date stays missing', () => {
    const sources = { EQUITY_ANALYTICS: { 'Beta Nifty 50 ETF': { mcap: { 'Large Cap': 100 }, stocks: [['Alpha Ltd.', 60], ['Beta Ltd.', 40]] } }, MF_PERF: { 'Beta Nifty 50 ETF': { aum: 5 } }, STOCK_RET: null };
    const p = proxyOf('Nifty 50', { ...sources, asOn: day });
    assert.match(p.footnote, /Nifty 50: proxied by Beta Nifty 50 ETF .*as on 2026-10-31 \(default awaiting the owner/);
    assert.equal(p.holdings!.weights.size, 2);
    const undated = proxyOf('Nifty 50', sources);
    assert.equal(undated.asOn.kind, 'missing');
    assert.match(undated.footnote, /no as-on date in the data/);
    const none = proxyOf('Nifty 100', { ...sources, asOn: day });
    assert.equal(none.choice.kind, 'none');
    assert.equal(none.holdings, null);
    assert.match(none.footnote, /not available: no proxy fund/);
  });

  test('on the embedded data: the proxy fund of each index (a result, printed), each with a company list', () => {
    const s = committedLookthroughSources();
    const ps = proxiesOf({ EQUITY_ANALYTICS: s.EQUITY_ANALYTICS, MF_PERF: s.MF_PERF, STOCK_RET: s.STOCK_RET, asOn: s.asOn.EQUITY_ANALYTICS! });
    assert.equal(ps.length, 6);
    for (const p of ps) {
      console.log(`index-proxy: ${p.footnote}`);
      assert.equal(p.choice.kind, 'proxy', p.index);
      assert.ok(p.holdings !== null && p.holdings.weights.size > 0, p.index);
      assert.ok(p.holdings!.keyedShare > 0.5, p.index);
    }
    // a book equal to its proxy has active share 0, on every index, however the vendor lists the weights (a list over 100
    // is scaled down to 100, so it too gives 0; a list under 100 keeps its shortfall as active share)
    for (const p of ps) {
      const book = new Map(p.holdings!.weights);
      const r = compareToProxy(book, 1, p, 'the proxy itself');
      near(val(r.activeShare), 100 - Math.min(100, p.holdings!.keyedPct), p.index);
      assert.ok(val(r.activeShare) < 1.5, p.index);
      assert.ok(val(r.overlap) <= 100 && val(r.activeShare) >= 0, p.index);
    }
  });
});

describe('per fund and per category sleeve (a synthetic book through the real look-through)', () => {
  const CR = 1e7;
  const rows = [
    bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', cat: 'Flexi Cap Fund', folio: 'F1', mv: 1 * CR }),
    bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Equity', cat: 'Flexi Cap Fund', folio: 'F2', mv: 3 * CR }),
    bookRow({ name: 'Delta Corporate Bond Fund-Reg(G)', asset: 'Debt', cat: 'Corporate Bond', folio: 'F3', mv: 2 * CR }),
  ];
  const holdings = reviewOf(rows).holdings;
  const items = itemsOf(holdings, new Map(holdings.map((h) => [h.id, lookthroughOf(h, WORLD)])));
  const proxy = proxyWith({});
  const withWeights = (w: Record<string, number>): IndexProxy => ({ ...proxy, holdings: { weights: new Map(Object.entries(w)), keyedPct: 100, keyedShare: 1 } });
  const KEY = { hdfc: 'isin:INE040A01034', infy: 'isin:INE009A01021', cummins: 'isin:INE298A01020' };

  test('the fund: Papa against HDFC 20, Infosys 30, other 50 = 40 overlap, 60 active share', () => {
    const rowsOut = activeShareRows(items, withWeights({ [KEY.hdfc]: 20, [KEY.infy]: 30, other: 50 }));
    const papa = rowsOut.find((r) => r.kind === 'fund' && r.label.startsWith('Papa'))!;
    near(val(papa.comparison.overlap), 40, 'overlap');
    near(val(papa.comparison.activeShare), 60, 'active share');
    assert.ok(!rowsOut.some((r) => r.label.startsWith('Delta')), 'a debt fund has no company list and no row');
  });

  test('the sleeve of two funds pools by market value: 37.5 overlap, 62.5 active share', () => {
    const rowsOut = activeShareRows(items, withWeights({ [KEY.hdfc]: 20, [KEY.infy]: 20, [KEY.cummins]: 5 }));
    const sleeve = rowsOut.find((r) => r.kind === 'sleeve' && r.label === 'Flexi Cap Fund')!;
    assert.equal(sleeve.funds, 2);
    near(val(sleeve.comparison.overlap), 37.5, 'overlap');
    near(val(sleeve.comparison.activeShare), 62.5, 'active share');
    assert.equal(rowsOut.filter((r) => r.kind === 'sleeve').length, 1, 'the debt category is no equity sleeve');
  });

  test('a fund against a proxy that lists exactly its companies: all 60 it lists in common, the cash and unlisted 40 is no company', () => {
    const papaWeights = { [KEY.hdfc]: 30, [KEY.infy]: 20, [KEY.cummins]: 10 };
    const r = activeShareRows(items, withWeights(papaWeights)).find((x) => x.kind === 'fund' && x.label.startsWith('Papa'))!;
    near(val(r.comparison.overlap), 60, 'Papa lists 60 in companies; the rest is cash and unlisted');
  });
});

describe('W-58b: coverage says what was compared; no throw on vendor data; the name rule; the date', () => {
  test('F1 known answer: a fund 80 keyed (A 50, B 30) and 20 unkeyed, proxy A 50, B 30, D 20: overlap 80, active share 20, coverage 0.80, never 1', () => {
    const r = compareToProxy(new Map([['A', 50], ['B', 30]]), 1, proxyWith({ A: 50, B: 30, D: 20 }), 'the fund');
    near(val(r.overlap), 80, 'overlap');
    near(val(r.activeShare), 20, 'active share');
    near((r.overlap as PresentValue<number>).coverage!, 0.8, 'coverage');
    near((r.activeShare as PresentValue<number>).coverage!, 0.8, 'coverage');
    near(r.unkeyed.book, 0.2, 'book unkeyed share');
    near(r.unkeyed.proxy, 0, 'proxy unkeyed share');
  });

  test('F1: under coverage_silent the keyed share decides: 40 keyed of 100 is not available, with the reason', () => {
    const r = compareToProxy(new Map([['A', 40]]), 1, proxyWith({ A: 40, D: 60 }), 'the fund');
    assert.equal(r.overlap.kind, 'missing');
    assert.match((r.overlap as { reason: string }).reason, /below coverage_silent 0\.5/);
    near(r.unkeyed.book, 0.6, 'unkeyed');
  });

  test('F1: the proxy side too (70 keyed, 30 cash-like), and the look-through coverage multiplies the book side', () => {
    const h = proxyHoldingsOf({ mcap: { 'Large Cap': 100 }, stocks: [['Alpha Ltd.', 70], ['TREPS', 30]] }, buildStockIndex(null))!;
    near(h.keyedShare, 0.7, 'proxy keyed share of its equity');
    const r = compareToProxy(new Map([['name:alpha', 100]]), 0.8, { ...proxyWith({}), holdings: h }, 'the scope');
    near((r.overlap as PresentValue<number>).coverage!, 0.7, 'min(0.8 x 1, 0.7)');
    near(r.unkeyed.proxy, 0.3, 'proxy unkeyed');
    const r2 = compareToProxy(new Map([['A', 90]]), 0.8, proxyWith({ A: 100 }), 'the scope');
    near((r2.overlap as PresentValue<number>).coverage!, 0.72, '0.8 x 0.9');
  });

  test('F2: a proxy whose weights add up to more than 101 is not available, naming the fund; it never throws', () => {
    const bad = proxyWith({ A: 60, B: 45 });
    const r = compareToProxy(new Map([['A', 60], ['B', 45]]), 1, bad, 'the scope');
    assert.equal(r.overlap.kind, 'missing');
    assert.match((r.overlap as { reason: string }).reason, /Test Nifty 500 Index Fund-Reg\(G\).*add up to more than 100%/);
    assert.equal(indexOverlap(equityOf([['A', 60], ['B', 45]]), bad).activeShare.kind, 'missing');
    const scaled = compareToProxy(new Map([['A', 60], ['B', 40.5]]), 1, proxyWith({ A: 60, B: 40.5 }), 'the scope');
    near(val(scaled.overlap), 100, 'between 100 and 101: the list is scaled down to 100');
    assert.ok(val(scaled.overlap) <= 100);
    assert.match((scaled.overlap as PresentValue<number>).prov.method, /adds to 100\.5000%.*scaled down to add to 100/);
  });

  test('F3: "Index" or "ETF" anywhere in the name; the variants stay rejected', () => {
    for (const n of ['Nippon India ETF Nifty 50 BeES', 'Nippon India Index Fund-Nifty 50 Plan(G)', 'Nippon India ETF Nifty 50']) assert.ok(namesIndexOnly(n, 'Nifty 50'), n);
    assert.ok(namesIndexOnly('Nippon India ETF Nifty Midcap 150', 'Nifty Midcap 150'));
    for (const n of ['Alpha ETF FoF Nifty 50', 'Alpha Nifty 50 Fund of Fund', 'Alpha Nifty 500 ETF', 'Alpha ETF Nifty 50 Equal Weight', 'Alpha ETF Nifty Next 50',
      'Alpha Nifty 50 Value 20 ETF', 'Alpha Nifty100 Low Volatility 30 Index Fund', 'Alpha Nifty Midcap 150 Momentum 50 Index Fund', 'Alpha Nifty 50 Shariah ETF', 'Alpha Nifty 50 Fund-Reg(G)']) {
      assert.ok(!namesIndexOnly(n, 'Nifty 50') && !namesIndexOnly(n, 'Nifty 100') && !namesIndexOnly(n, 'Nifty Midcap 150'), n);
    }
  });

  test('F4: the footnote prints the record\'s date as a date, never a day number', () => {
    const sources = { EQUITY_ANALYTICS: { 'Beta Nifty 50 ETF': { mcap: { 'Large Cap': 100 }, stocks: [['Alpha Ltd.', 100]] } }, MF_PERF: { 'Beta Nifty 50 ETF': { aum: 5 } }, STOCK_RET: null };
    const p = proxyOf('Nifty 50', { ...sources, asOn: day });
    assert.match(p.footnote, /holdings as on 2026-10-31/);
    assert.doesNotMatch(p.footnote, /day 20757/);
    const r = compareToProxy(new Map([['name:alpha', 100]]), 1, p, 'x');
    assert.equal((r.overlap as PresentValue<number>).prov.vintage, '2026-10-31');
  });
});

// W-83, the owner's ruling of 7 Dec 2026 ("Scale the list to 100"): a proxy list adding to over 100, up to 101, is scaled
// down so it adds to exactly 100, each weight w x 100 / total, not rounded, and the method says so. Hand-worked:
//   list A 50.02, B 30.01, C 20.01 adds to 100.04; scaled A 50, B 29.998000799680128, C 20.001999200319872 (sum 100).
//   1) book = the same three lines: overlap 100, active share 0 (before: 100 by the cap).
//   2) book A 40, B 30.01, C 10: overlap 40 + 29.998000799680128 + 10 = 79.99800079968013, active share
//      20.001999200319872, printed 20.00 (before: 80.01 and 19.99).
//   3) a list adding to 101.00 (50.5, 30.3, 20.2; 101 in float) is scaled to 50, 30, 20; 101.01 is refused as today.
//   4) a list adding to exactly 100, or to 96, is used as read: no scaling, no note (96: coverage 0.96, as today).
//   5) float noise: A 30, B 20.07, C 49.97 scales to a Σ of 100.00000000000001 (clamped to 100); A 30, B 20.37, C 49.67
//      to 99.99999999999999 (active share 1.4e-14, printed 0.00). No printed figure reads 100.01, 99.99 or -0.00.
describe('W-83: a proxy list adding to over 100, up to 101, is scaled down to add to 100', () => {
  const LIST = { A: 50.02, B: 30.01, C: 20.01 };
  const NOTE = /; the proxy list adds to 100\.0400% \(a listing over 100, KI-350\), so its weights are scaled down to add to 100 \(the owner's ruling of 7 Dec 2026; the 1-point width is a default awaiting the owner\)$/;
  const methodOf = (r: { overlap: Value<number> }): string => (r.overlap as PresentValue<number>).prov.method;

  test('the scaled weights, not rounded, add to 100; the list as read is kept', () => {
    const p = proxyWith(LIST);
    const s = scaledProxyWeights(p.holdings!);
    assert.equal(s.scaledFrom, 100.04);
    assert.equal(s.weights.get('A'), 50);
    assert.equal(s.weights.get('B'), 29.998000799680128);
    assert.equal(s.weights.get('C'), 20.001999200319872);
    assert.equal([...s.weights.values()].reduce((x, y) => x + y, 0), 100);
    assert.equal(p.holdings!.keyedPct, 100.04, 'the record keeps its own total');
    assert.equal(p.holdings!.weights.get('A'), 50.02, 'the record keeps its own weights');
  });

  test('known answer 1: a book of the same three lines: overlap 100, active share 0, the note said', () => {
    const r = compareToProxy(new Map(Object.entries(LIST)), 1, proxyWith(LIST), 'the fund');
    assert.equal(val(r.overlap), 100);
    assert.equal(val(r.activeShare), 0);
    assert.match(methodOf(r), NOTE);
    assert.equal((r.activeShare as PresentValue<number>).prov.method, methodOf(r), 'the active share carries the same note');
  });

  test('known answer 2: book A 40, B 30.01, C 10: overlap 79.99800079968013, active share 20.001999200319872, printed 20.00', () => {
    const r = compareToProxy(new Map([['A', 40], ['B', 30.01], ['C', 10]]), 1, proxyWith(LIST), 'the fund');
    assert.equal(val(r.overlap), 79.99800079968013);
    assert.equal(val(r.activeShare), 20.001999200319872);
    assert.equal(pctText(val(r.activeShare)), pctText(20));
    assert.equal(pctText(val(r.overlap)), pctText(80));
    assert.equal(r.commonCompanies, 3);
    assert.match(methodOf(r), NOTE);
    near((r.overlap as PresentValue<number>).coverage!, 0.8001, 'coverage: the book lists 80.01 of its equity; the scaling changes no coverage');
  });

  test('known answer 3: a list adding to 101.00 is scaled (the note prints 101.0000); 101.01 is refused with today\'s text', () => {
    const r = compareToProxy(new Map([['A', 50], ['B', 30], ['C', 20]]), 1, proxyWith({ A: 50.5, B: 30.3, C: 20.2 }), 'the fund');
    assert.equal(val(r.overlap), 100);
    assert.equal(val(r.activeShare), 0);
    assert.match(methodOf(r), /the proxy list adds to 101\.0000% .*scaled down to add to 100/);
    const bad = compareToProxy(new Map([['A', 50]]), 1, proxyWith({ A: 50.5, B: 30.3, C: 20.21 }), 'the fund');
    assert.equal(bad.overlap.kind, 'missing');
    assert.equal((bad.overlap as { status: string }).status, STATUS.INVALID_SOURCE);
    assert.match((bad.overlap as { reason: string }).reason, /add up to more than 100% \(101\.01% of its equity\), so the record cannot be used/);
  });

  test('known answer 4: a list adding to exactly 100, or to 96, is used as read, with no note (default awaiting the owner)', () => {
    const r100 = compareToProxy(new Map([['A', 40], ['B', 30]]), 1, proxyWith({ A: 50, B: 30, C: 20 }), 'the fund');
    near(val(r100.overlap), 70, 'overlap');
    assert.doesNotMatch(methodOf(r100), /scaled|capped|KI-350/);
    const p96 = proxyWith({ A: 50, B: 30, C: 16 }, 0.96);
    assert.equal(scaledProxyWeights(p96.holdings!).scaledFrom, null);
    const r96 = compareToProxy(new Map([['A', 50], ['B', 30], ['C', 20]]), 1, p96, 'the fund');
    near(val(r96.overlap), 96, 'not scaled up: the shortfall counts as active share');
    near(val(r96.activeShare), 4, 'active share');
    near((r96.overlap as PresentValue<number>).coverage!, 0.96, 'coverage');
    assert.doesNotMatch(methodOf(r96), /scaled|capped|KI-350/);
  });

  test('known answer 5: float noise either side of 100 never prints 100.01, 99.99 or -0.00, and no overlap is above 100', () => {
    for (const w of [{ A: 30, B: 20.07, C: 49.97 }, { A: 30, B: 20.37, C: 49.67 }, LIST, { A: 60, B: 40.04 }, { A: 50.5, B: 30.3, C: 20.2 }]) {
      const r = compareToProxy(new Map(Object.entries(w)), 1, proxyWith(w), 'the fund');
      const o = val(r.overlap); const a = val(r.activeShare);
      assert.ok(o <= 100 && o >= 0 && a >= 0 && a <= 100, JSON.stringify([w, o, a]));
      near(o, 100, 'overlap'); near(a, 0, 'active share');
      for (const t of [pctText(o), pctText(a)]) assert.ok(!/100\.01|99\.99|-0\.00/.test(t), t);
      assert.equal(pctText(o), pctText(100));
      assert.equal(pctText(a), pctText(0));
    }
    // the case that sums to 100.00000000000001 unclamped is 100 exactly
    assert.equal(val(compareToProxy(new Map([['A', 30], ['B', 20.07], ['C', 49.97]]), 1, proxyWith({ A: 30, B: 20.07, C: 49.97 }), 'x').overlap), 100);
  });

  test('the book side is never scaled: a book listing over 100 against a list of 100 meets the list', () => {
    const r = compareToProxy(new Map([['A', 60], ['B', 40.5]]), 1, proxyWith({ A: 60, B: 40 }), 'the fund');
    assert.equal(val(r.overlap), 100);
    assert.doesNotMatch(methodOf(r), /scaled/);
  });
});
