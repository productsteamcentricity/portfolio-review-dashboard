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
  namesIndexOnly, NO_PROXY_REASON, proxiesOf, proxyHoldingsOf, proxyOf, scopeWeights, type IndexProxy, type ProxyHoldings,
} from '../../../app/src/engine/lookthrough/index-proxy.ts';
import config from '../../../app/src/config/index-proxies.json' with { type: 'json' };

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

  test('a source listing a little over 100 (KI-350) is capped at 100 and the method says so', () => {
    const r = indexOverlap(equityOf([['A', 60], ['B', 40.04]]), proxyWith({ A: 60, B: 40.04 }));
    assert.equal(val(r.overlap), 100);
    assert.equal(val(r.activeShare), 0);
    assert.match((r.overlap as PresentValue<number>).prov.method, /listing over 100, KI-350/);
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
    // a book equal to its proxy has active share 0, on every index, however the vendor lists the weights
    for (const p of ps) {
      const book = new Map(p.holdings!.weights);
      const r = compareToProxy(book, 1, p, 'the proxy itself');
      near(val(r.activeShare), 100 - Math.min(100, p.holdings!.keyedPct), p.index);
      assert.ok(val(r.activeShare) < 1.5, p.index);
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
    const capped = compareToProxy(new Map([['A', 60], ['B', 40.5]]), 1, proxyWith({ A: 60, B: 40.5 }), 'the scope');
    assert.equal(val(capped.overlap), 100, 'between 100 and 101: capped at 100');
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
