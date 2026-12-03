// covers: E-15 E-16 E-17 E-18 E-30 E-91 E-92 KI-051 AC-11 M2.2
// The non-mutual-fund classifier on 31 synthetic product names, against known answers and against the live page's
// own rules (re-stated below from index.html: _pcrRe, nonMfClass, productClass, isDirectEquity, isCommodity,
// liquidityClass). Every difference from the live page must be an entry of app/src/engine/classify/parity-ledger.json.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { classifyProduct, NOT_CLASSIFIED } from '../../../app/src/engine/classify/product-class.ts';
import { legacyDirectEquity, readDirectEquity } from '../../../app/src/engine/classify/direct-equity.ts';
import { liquidityClass } from '../../../app/src/engine/classify/liquidity.ts';
import { readLiquidity } from '../../../app/src/engine/classify/liquidity-rules.ts';
import { benchmarkOf, categoryKey, indexKey, BENCHMARK_ROWS } from '../../../app/src/engine/classify/benchmarks.ts';

const RULES_JSON = JSON.parse(readFileSync('data/refdata/PRODUCT_CLASS_RULES.json', 'utf8')) as Record<string, unknown>[];
const RULES = parseProductClassRules(RULES_JSON);
const LEDGER = JSON.parse(readFileSync('app/src/engine/classify/parity-ledger.json', 'utf8')) as { entries: { id: string; kind: string }[] };

// ---- the live page's logic, as in index.html (read-only copy) ----
function pcrRe(list: string[] | undefined): RegExp | null {
  if (!list || !list.length) return null;
  return new RegExp('(^|[^a-z0-9])(' + list.map((k) => {
    const w = String(k).toLowerCase().replace(/[^a-z0-9\s$-]/g, '').replace(/\$/g, '\\$').replace(/[\s-]+/g, '[\\s-]*');
    return w + ((/\\\$$/.test(w) || w === 'usd' || w === 'us') ? '(?![a-z])' : '(?![a-z0-9])');
  }).join('|') + ')', 'i');
}
const LIVE = RULES_JSON.map((r) => ({
  label: r.label as string, first: !!r.beforePmsAifSif, kw: pcrRe(r.keywords as string[]), unless: pcrRe(r.unlessAny as string[]),
  not: pcrRe(r.notIf as string[]), name: pcrRe(r.nameAny as string[]), and: pcrRe(r.andAny as string[]),
}));
function liveNonMf(product: string, name: string) {
  for (const r of LIVE) {
    if (r.kw && r.kw.test(product) && !(r.unless && r.unless.test(product)) && !(r.not && r.not.test(product))
      && !(r.name && !r.name.test(name)) && !(r.and && !r.and.test(product) && !r.and.test(name))) return r;
  }
  return null;
}
function liveProductClass(product: string, name: string): string {
  const p = product.toUpperCase();
  const r = liveNonMf(product, name);
  if (r && r.first) return r.label;
  if (p.indexOf('PMS') >= 0) return 'PMS';
  if (p.indexOf('AIF') >= 0) return 'AIF';
  if (p.indexOf('SIF') >= 0) return 'SIF';
  if (r) return r.label;
  return 'MF';
}
const liveEffective = (product: string, name: string): string =>
  legacyDirectEquity(product) && !liveNonMf(product, name) ? 'Direct equity' : liveProductClass(product, name);

type Case = {
  product: string; name?: string; category?: string; asset?: string; isin?: string;
  label: string; cls: string | null; assetClass: string | null; liquidity: string | null;
  commodity?: boolean; lookThrough?: string; ledger?: string[];
};
const CASES: Case[] = [
  { product: 'Mutual Funds', name: 'Alpha Bluechip Fund', category: 'Large Cap Fund', asset: 'Equity', label: 'MF', cls: 'MF', assetClass: 'Equity', liquidity: 'Open Ended', lookThrough: 'normal' },
  { product: 'Mutual Fund - Direct Plan', name: 'Beta Liquid Fund', category: 'Liquid Fund', asset: 'Fixed Income', label: 'MF', cls: 'MF', assetClass: 'Debt', liquidity: 'Open Ended' },
  { product: 'Mutual Funds', name: 'Gamma Interval Plan', category: 'Close Ended Debt', asset: 'Debt', label: 'MF', cls: 'MF', assetClass: 'Debt', liquidity: 'Close Ended' },
  { product: 'PMS', name: 'Delta Growth Portfolio', label: 'PMS', cls: 'PMS', assetClass: null, liquidity: 'Open Ended', lookThrough: 'normal' },
  { product: 'AIF Cat III', name: 'Epsilon Long Short', label: 'AIF', cls: 'AIF', assetClass: null, liquidity: 'Close Ended', lookThrough: 'normal' },
  { product: 'SIF', name: 'Zeta Strategy', label: 'SIF', cls: 'SIF', assetClass: null, liquidity: null, ledger: ['PL-5'] },
  { product: 'ETF', name: 'Eta Gold BeES', category: 'Gold ETF', label: 'MF', cls: 'MF', assetClass: 'Commodity', liquidity: 'Open Ended', commodity: true },
  { product: 'Mutual Funds', name: 'Theta Silver FoF', category: 'Silver FoF', asset: 'Commodities', label: 'MF', cls: 'MF', assetClass: 'Commodity', liquidity: 'Open Ended', commodity: true },
  { product: 'GIFT City AIF', name: 'Iota Fund', label: 'GIFT City funds', cls: 'OTHER', assetClass: null, liquidity: 'Close Ended' },
  { product: 'Off-shore Fund', name: 'Kappa Global', label: 'Offshore funds', cls: 'OTHER', assetClass: null, liquidity: 'Open Ended' },
  { product: 'USD Bond', name: 'Lambda 5.25% 2030', label: 'US-dollar bonds (through LRS)', cls: 'BOND', assetClass: 'Debt', liquidity: 'Open Ended' },
  { product: 'Bonds', name: 'Mu Finance NCD 2029', label: 'Rupee bonds and NCDs', cls: 'BOND', assetClass: 'Debt', liquidity: 'Open Ended' },
  { product: 'Unlisted NCD', name: 'Nu Capital NCD', label: 'Rupee bonds and NCDs', cls: 'BOND', assetClass: 'Debt', liquidity: 'Close Ended' },
  { product: 'Fixed Deposit', name: 'Xi Bank FD', label: 'Fixed deposits', cls: 'OTHER', assetClass: 'Debt', liquidity: null, ledger: ['PL-5'] },
  { product: 'REIT', name: 'Omicron Office REIT', label: 'REITs and InvITs', cls: 'OTHER', assetClass: 'REITs/InvITs', liquidity: 'Open Ended' },
  { product: 'InvIT', name: 'Pi Roads InvIT', label: 'REITs and InvITs', cls: 'OTHER', assetClass: 'REITs/InvITs', liquidity: 'Open Ended' },
  { product: 'Unlisted Shares', name: 'Rho Technologies Ltd', label: 'Unlisted shares', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Close Ended' },
  { product: 'Unlisted-Direct', name: 'Sigma Labs', label: 'Unlisted shares', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Close Ended' },
  { product: 'P2P Lending', name: 'Tau Platform', label: 'P2P lending', cls: 'OTHER', assetClass: 'Debt', liquidity: 'Open Ended' },
  { product: 'Sovereign Gold Bond', name: 'SGB 2031 Series II', label: 'Sovereign gold bonds', cls: 'OTHER', assetClass: 'Commodity', liquidity: 'Open Ended', commodity: true, lookThrough: 'excluded-by-design', ledger: ['PL-4'] },
  { product: 'SGB', name: 'Upsilon Gold Tranche', label: 'Sovereign gold bonds', cls: 'OTHER', assetClass: 'Commodity', liquidity: 'Open Ended', commodity: true, lookThrough: 'excluded-by-design', ledger: ['PL-4'] },
  { product: 'Market Linked Debenture', name: 'Phi Nifty Linked 2028', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-3'] },
  { product: 'Structured Products', name: 'Chi Note', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-3'] },
  { product: 'Direct Equity', name: 'Psi Industries Ltd', asset: 'Equity', label: 'Direct equity', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Open Ended' },
  { product: 'Stocks', name: 'Omega Ltd', label: 'Direct equity', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Open Ended' },
  { product: 'Pre-IPO Shares', name: 'Alef Retail', label: 'Direct equity', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Close Ended' },
  { product: 'Gossip Media', name: 'Bet Media Ltd', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-1', 'PL-2'] },
  { product: 'Insurance Policy', name: 'Gimel Life Plan', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-2'] },
  { product: '', name: 'Dalet Unknown', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-2'] },
  { product: 'Art Collectibles', name: 'He Gallery', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-2'] },
];

describe('classifier known answers and parity (E-15 to E-18)', () => {
  const found = new Set<string>();
  for (const c of CASES) {
    test(`${c.product || '(blank)'} / ${c.name}`, () => {
      const r = classifyProduct({ product: c.product, name: c.name, category: c.category, assetLabel: c.asset, isin: c.isin }, RULES);
      assert.equal(r.label, c.label);
      assert.equal(r.productClass, c.cls);
      assert.equal(r.assetClass, c.assetClass);
      assert.equal(r.liquidity.label, c.liquidity);
      assert.equal(r.commodity, c.commodity ?? false);
      if (c.lookThrough) assert.equal(r.lookThrough, c.lookThrough);
      if (c.cls === null) assert.ok(r.reason && r.reason.length > 0, 'a product not classified says why');
      // parity: class, then liquidity; a difference must be in the ledger
      const diffs: string[] = [];
      if (liveEffective(c.product, c.name ?? '') !== r.label) diffs.push('class');
      const liveLiq = liquidityClass(c.product, c.category ?? '');
      if (liveLiq !== r.liquidity.label) diffs.push('liquidity');
      const listed = (c.ledger ?? []).map((id) => LEDGER.entries.find((e) => e.id === id)).filter((e) => e !== undefined);
      assert.equal(listed.length, (c.ledger ?? []).length, 'every ledger id exists');
      for (const d of diffs) assert.ok(listed.some((e) => e.kind === d), `unlisted ${d} difference from the live page`);
      for (const e of listed) if (e.kind === 'class' || e.kind === 'liquidity') {
        assert.ok(diffs.includes(e.kind) || (c.ledger ?? []).length > diffs.length, `stale ledger entry ${e.id}`);
        found.add(e.id);
      }
    });
  }

  test('there are at least 25 cases and every ledger entry of class or liquidity kind is exercised', () => {
    assert.ok(CASES.length >= 25);
    for (const e of LEDGER.entries.filter((x) => x.kind === 'class' || x.kind === 'liquidity')) assert.ok(found.has(e.id), e.id);
  });

  test('the legacy liquidity rule, as data, agrees with liquidity.ts for every non-undecided product', () => {
    const probes: [string, string][] = [['AIF', ''], ['Unlisted Shares', ''], ['Pre IPO', ''], ['Mutual Funds', 'Interval Fund'], ['Mutual Funds', 'FMP'], ['Mutual Funds', 'Retirement Plan'], ['Mutual Funds', 'ELSS'], ['PMS', ''], [' ', null as unknown as string]];
    for (const [p, k] of probes) assert.equal(readLiquidity(p, k).label, liquidityClass(p, k), `${p}/${k}`);
  });
});

describe('direct equity (E-16, N-4, ISIN first)', () => {
  test('a bare "sip" inside a word is no longer a share; the whole word still is', () => {
    assert.equal(readDirectEquity('Gossip Media').directEquity, false);
    assert.equal(legacyDirectEquity('Gossip Media'), true);
    assert.equal(readDirectEquity('SIP').directEquity, true);
  });
  test('an equity-share ISIN marks a share; a fund ISIN or a fund text does not', () => {
    assert.deepEqual(readDirectEquity('Holdings', 'INE009A01021'), { directEquity: true, how: 'isin' });
    assert.equal(readDirectEquity('Holdings', 'INF209K01157').directEquity, false);
    assert.equal(readDirectEquity('Mutual Funds', 'INE009A01021').directEquity, false);
    assert.equal(readDirectEquity('Bonds', 'INE009A01021').directEquity, false);
  });
  test('the ISIN of an unlisted-share product still gets the shared rule (unlisted share, not a listed stock)', () => {
    const r = classifyProduct({ product: 'Unlisted Shares', name: 'Rho', isin: 'INE009A01021' }, RULES);
    assert.equal(r.label, 'Unlisted shares');
    assert.equal(r.directEquity, false);
  });
});

describe('benchmark table (E-30, E-91, E-92; AC-11 spirit: a missing benchmark is stated, never guessed)', () => {
  test('a documented pairing is returned unchanged from the reference tables', () => {
    const r = benchmarkOf('Large Cap Fund');
    assert.equal(r.benchmark, 'Nifty 100 - TRI');
    assert.equal(benchmarkOf('Large Cap Funds').benchmark !== null, true);
    assert.equal(indexKey('Nifty 100 - TRI'), indexKey('NIFTY 100 TRI'));
    assert.equal(benchmarkOf('Mid Cap Fund').benchmark, 'Nifty Midcap 150 - TRI');
    assert.equal(benchmarkOf('Small Cap Fund').benchmark, 'Nifty Smallcap 250 - TRI');
  });
  test('the two reference maps disagree on exactly one category, and the table says so instead of choosing', () => {
    const byKey = new Map<string, Set<string>>();
    for (const r of BENCHMARK_ROWS) byKey.set(categoryKey(r.category), (byKey.get(categoryKey(r.category)) ?? new Set()).add(indexKey(r.benchmark)));
    const conflicts = [...byKey].filter(([, s]) => s.size > 1).map(([k]) => k);
    assert.deepEqual(conflicts, ['multicap']);
    const r = benchmarkOf('Multi Cap Fund');
    assert.equal(r.benchmark, null);
    assert.ok('reason' in r && /different indexes/.test(r.reason));
  });
  test('no first-match: "Small & Mid Cap" has no benchmark (KI-303 stays open)', () => {
    const r = benchmarkOf('Small & Mid Cap');
    assert.equal(r.benchmark, null);
  });
  test('classes without a documented benchmark get none, with the reason', () => {
    for (const c of ['Rupee bonds and NCDs', 'Fixed deposits', 'REITs and InvITs', 'Unlisted shares', 'Sovereign gold bonds', 'Direct equity', 'Other, not classified', '']) {
      const r = benchmarkOf(c);
      assert.equal(r.benchmark, null, c);
      assert.ok('reason' in r && r.reason.length > 0);
    }
  });
  test('PMS and AIF carry only the whole-class pairing the reference data gives', () => {
    assert.equal(benchmarkOf('PMS').benchmark, 'BSE 500 TRI');
    assert.equal(benchmarkOf('AIF').benchmark, 'BSE 500 TRI');
  });
});
