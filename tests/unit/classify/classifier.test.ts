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
  commodity?: boolean; lookThrough?: string; ledger?: string[]; src?: 'file' | 'default' | null; reason?: RegExp;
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
  { product: 'P2P Lending', name: 'Tau Platform', label: 'P2P lending', cls: 'OTHER', assetClass: null, liquidity: 'Open Ended' },
  { product: 'P2P Lending', name: 'Tau Platform', asset: 'Debt', label: 'P2P lending', cls: 'OTHER', assetClass: 'Debt', liquidity: 'Open Ended', src: 'file' },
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
  // W-27: every failing input of the Gate B review (V-12), and ten of mixed product text, name and ISIN.
  { product: 'SIP', name: 'Alpha Liquid Fund - Growth', label: 'MF', cls: 'MF', assetClass: null, liquidity: 'Open Ended', lookThrough: 'normal', ledger: ['PL-1'] },
  { product: 'MF SIP', name: 'Alpha Corporate Bond Fund', label: 'MF', cls: 'MF', assetClass: null, liquidity: 'Open Ended', lookThrough: 'normal', ledger: ['PL-1'] },
  { product: 'SIP', name: '', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-1'], reason: /way of buying/ },
  { product: 'Systematic Investment Plan', name: 'Beta Equity Fund', label: 'MF', cls: 'MF', assetClass: null, liquidity: 'Open Ended', ledger: [] },
  { product: 'Gold Bond', name: 'GOI 2.50% 2032', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /gold bond.*bond or debenture/ },
  { product: 'Stock', name: 'Lambda Liquid Fund', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /share.*fund/ },
  { product: 'Equity', name: 'Mu Flexi Cap Fund', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /share.*fund/ },
  { product: 'Holdings', name: 'Beta Liquid Fund', isin: 'INE009A01021', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /ISIN.*share.*name.*fund/ },
  { product: 'ETFs', name: 'Beta Liquid Fund', isin: 'INE009A01021', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /fund.*share/ },
  { product: 'Sovereign Gold Bond', name: 'Alpha Gold Fund', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /gold bond.*fund/ },
  { product: 'Bonds', name: 'Alpha Corporate Bond Fund', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /bond or debenture.*fund/ },
  { product: 'Mutual Funds', name: 'GOI 7.26% 2033', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /fund.*bond or debenture/ },
  { product: 'Stocks', name: 'Bluechip Gold ETF', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /share.*fund/ },
  { product: 'Bonds', name: 'SGB 2031 Series II', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /bond or debenture.*gold bond/ },
  { product: 'Stock', name: 'Alpha Ltd', isin: 'INF209K01157', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'], reason: /share.*ISIN.*fund/ },
  { product: 'Unlisted Shares', name: 'Rho Ltd', isin: 'INF209K01157', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Close Ended', ledger: ['PL-8'] },
  { product: 'ETFs', name: 'Gold BeES', isin: 'INE009A01021', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'] },
  { product: 'Mutual Funds', name: 'Mu Fund', isin: 'INE009A01021', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'] },
  { product: 'Bonds', name: 'Mu NCD', isin: 'INE009A01021', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-8'] },
  { product: 'Gold Bond', name: 'Gold Bond 2.50% 2032 Series IV', label: 'Sovereign gold bonds', cls: 'OTHER', assetClass: 'Commodity', liquidity: 'Open Ended', commodity: true, lookThrough: 'excluded-by-design', src: 'default', ledger: ['PL-4'] },
  { product: 'Direct Equity', name: 'Gold Fields Ltd', label: 'Direct equity', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Open Ended', commodity: true, src: 'default' },
  { product: 'Holdings', name: 'Alpha Fund', isin: 'INF209K01157', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', ledger: ['PL-2'] },
  { product: 'Gold', name: 'Alpha Gold Savings Fund', label: NOT_CLASSIFIED, cls: null, assetClass: null, liquidity: 'Open Ended', commodity: true, ledger: ['PL-2'] },
  { product: 'Holdings', name: 'Beta Ltd', isin: 'INE009A01021', label: 'Direct equity', cls: 'EQUITY', assetClass: 'Equity', liquidity: 'Open Ended', src: 'default', ledger: ['PL-6'] },
  { product: 'Diversified Equity', name: 'Zeta Strategy', label: 'SIF', cls: 'SIF', assetClass: null, liquidity: 'Open Ended' },
  { product: 'Unclassified', name: 'Eta Strategy', label: 'SIF', cls: 'SIF', assetClass: null, liquidity: 'Open Ended' },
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
      if (c.reason) assert.match(r.reason ?? '', c.reason);
      if (c.src !== undefined) assert.equal(r.assetSource, c.src);
      else if (c.assetClass !== null && !c.asset) assert.equal(r.assetSource, 'default', 'an asset class the engine fills in is marked default');
      if (c.assetClass === null) assert.equal(r.assetSource, null);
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
    // KI-132: the product "SIP" is not a share (the live page says it is); no SIP wording is.
    for (const t of ['SIP', 'SIPs', 'MF SIP', 'Mutual Fund SIP', 'Systematic Investment Plan']) {
      assert.equal(readDirectEquity(t).directEquity, false, t);
      assert.equal(readDirectEquity(t, 'INE009A01021').directEquity, false, `${t} with a share ISIN`);
    }
    assert.equal(legacyDirectEquity('SIP'), true, 'the live bug the ledger entry PL-1 records');
    assert.equal(readDirectEquity('Stock SIP').directEquity, false);
  });
  test('an ETF word of any form is not a share, even with a share ISIN', () => {
    assert.equal(readDirectEquity('ETFs', 'INE009A01021').directEquity, false);
    assert.equal(readDirectEquity('Gold ETF').directEquity, false);
    assert.equal(readDirectEquity('MF', 'INE009A01021').directEquity, false);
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

describe('W-27: conflicts, defaults and parity of the kept and benchmark lookups', () => {
  const classify = (product: string, name: string, extra: Record<string, string> = {}) => classifyProduct({ product, name, ...extra }, RULES);

  test('a disagreement gives no class and no asset class from the engine, naming both readings', () => {
    const r = classify('Gold Bond', 'GOI 2.50% 2032');
    assert.equal(r.how, 'conflict');
    assert.equal(r.assetClass, null);
    assert.equal(r.commodity, false);
    assert.match(r.reason ?? '', /product text "Gold Bond".*name "GOI 2\.50% 2032"/);
    assert.ok(r.assetReason && r.assetReason.length > 0);
  });
  test('the base file own asset label still stands on a conflict (it is the file, not the engine)', () => {
    const r = classify('Stock', 'Lambda Liquid Fund', { assetLabel: 'Debt' });
    assert.equal(r.label, NOT_CLASSIFIED);
    assert.equal(r.assetClass, 'Debt');
    assert.equal(r.assetSource, 'file');
  });
  test('the commodity check reads the product text; a gold word never makes a share or a bond a Commodity asset', () => {
    assert.equal(classify('Gold', 'Alpha Savings Plan').commodity, true);
    assert.equal(classify('Silver ETF', 'Alpha Plan').assetClass, 'Commodity');
    assert.equal(classify('Direct Equity', 'Gold Fields Ltd').assetClass, 'Equity');
    assert.equal(classify('Bonds', 'Mu Gold Loan NCD').assetClass, 'Debt');
  });
  test('P2P lending takes Debt from the base file only (MOD-04, 26 Nov 2026)', () => {
    assert.equal(classify('P2P Lending', 'Tau').assetClass, null);
    assert.match(classify('P2P Lending', 'Tau').assetReason ?? '', /base file/);
    assert.equal(classify('P2P Lending', 'Tau', { assetLabel: 'Debt' }).assetClass, 'Debt');
  });
  test('every asset class the engine fills in is marked default; the file label is marked file', () => {
    for (const [p, n] of [['Fixed Deposit', 'Xi Bank FD'], ['REIT', 'Omicron REIT'], ['InvIT', 'Pi InvIT'], ['Direct Equity', 'Psi Ltd'], ['Unlisted Shares', 'Rho Ltd'], ['Bonds', 'Mu NCD'], ['SGB', 'SGB 2031']]) {
      const r = classify(p as string, n as string);
      assert.equal(r.assetSource, 'default', p);
      assert.equal(r.assetHow, 'derived', p);
    }
    assert.equal(classify('Fixed Deposit', 'Xi', { assetLabel: 'Fixed Income' }).assetSource, 'file');
  });
  test('KI-132 own example: the product "SIP" is not direct equity, with or without a fund name', () => {
    assert.equal(classify('SIP', '').directEquity, false);
    assert.equal(classify('SIP', 'Alpha Liquid Fund').directEquity, false);
    assert.equal(classify('SIP', 'Alpha Liquid Fund').label, 'MF');
    assert.equal(classify('Gossip Ventures', 'Bet Ltd').directEquity, false);
    assert.equal(classify('Mutual Fund SIP', 'Beta Fund').label, 'MF');
  });
  test('a plain, agreeing holding is never turned into a conflict', () => {
    for (const [p, n, label] of [['Mutual Funds', 'Alpha Bluechip Fund', 'MF'], ['Bonds', 'Mu Finance NCD 2029', 'Rupee bonds and NCDs'], ['Direct Equity', 'Psi Industries Ltd', 'Direct equity'], ['ETF', 'Eta Gold BeES', 'MF'], ['PMS', 'Delta Growth Portfolio', 'PMS']]) {
      assert.equal(classify(p as string, n as string).label, label, p);
    }
  });

  test('kept: "Diversified" and "Unclassified" read as SIF exactly as the live page does (PL-7)', () => {
    assert.ok(LEDGER.entries.some((e) => e.id === 'PL-7' && e.kind === 'kept'));
    for (const p of ['Diversified Equity', 'Unclassified']) {
      assert.equal(liveProductClass(p, ''), 'SIF');
      assert.equal(classify(p, '').label, 'SIF');
    }
  });

  // The live page's benchmark lookup (resolveBench, then benchmarkFor), restated from index.html. A bucket is guessed from
  // the category for the probe: the page decides it from the holding.
  const BENCH_FILE = JSON.parse(readFileSync('data/refdata/BENCHMARKS.json', 'utf8')) as Record<string, string>;
  function liveBenchmarkFor(cat: string, bucket: string): string {
    const k = cat.toLowerCase();
    if (bucket === 'Commodity MF' || /\bgold\b|\bsilver\b|bullion|precious\s*metal|commodit/.test(k)) return /silver/.test(k) ? 'Domestic Price of Silver' : 'Domestic Price of Gold';
    const debtLiquid = /overnight|liquid|money.?market|ultra.?short/;
    const debtGilt = /gilt|constant|g.?sec/;
    const debtShort = /low.?duration|short.?duration|short.*mid|mid.*term|corporate.?bond|banking.*psu|psu.*bank|floating|float|credit.?risk/;
    if (bucket === 'Debt MF') {
      if (debtLiquid.test(k)) return 'CRISIL Liquid Debt Index';
      if (debtGilt.test(k)) return 'CRISIL 10 Year Gilt Index';
      if (debtShort.test(k)) return 'CRISIL Short Term Bond Index';
      return 'CRISIL Composite Bond Index';
    }
    if (/large.*mid|mid.*large/.test(k)) return 'Nifty LargeMidcap 250 - TRI';
    if (/large/.test(k)) return 'Nifty 100 - TRI';
    if (/mid/.test(k)) return 'Nifty Midcap 150 - TRI';
    if (/small/.test(k)) return 'Nifty Smallcap 250 - TRI';
    if (/flexi/.test(k)) return 'Nifty 500 - TRI';
    if (/multi.*cap/.test(k)) return 'Nifty 500 Multicap 50:25:25 - TRI';
    if (/focus/.test(k)) return 'Nifty 500 - TRI';
    if (/value|contra/.test(k)) return 'BSE 500 - TRI';
    if (/elss|tax/.test(k)) return 'Nifty 500 - TRI';
    if (/dividend/.test(k)) return 'Nifty Dividend Opportunities 50 - TRI';
    if (/thematic|sector/.test(k)) return 'Nifty 500 - TRI';
    if (/index fund|etf/.test(k)) return 'Nifty 50 - TRI';
    if (/global|internat|overseas/.test(k)) return 'MSCI World Net Return Index';
    if (debtLiquid.test(k)) return 'CRISIL Liquid Debt Index';
    if (debtGilt.test(k)) return 'CRISIL 10 Year Gilt Index';
    if (debtShort.test(k)) return 'CRISIL Short Term Bond Index';
    if (/medium|long.?duration|dynamic.?bond|government|bond|debt/.test(k)) return 'CRISIL Composite Bond Index';
    if (/arbitrage/.test(k)) return 'Nifty 50 Arbitrage Index';
    if (/equity.?savings/.test(k)) return 'Nifty Equity Savings Index';
    if (/conservative.*hybrid|hybrid.*85/.test(k)) return 'CRISIL Hybrid 85+15 Conservative Index';
    if (/aggressive.*hybrid|hybrid.*35|balanced.*hybrid/.test(k)) return 'CRISIL Hybrid 35+65 Aggressive Index';
    if (/balanced.?advantage|dynamic.?asset/.test(k)) return 'Nifty 50 Hybrid Composite Debt 65:35 Index';
    if (/multi.?asset/.test(k)) return 'Nifty 500 - TRI';
    if (/equity.?oriented|hybrid/.test(k)) return 'CRISIL Hybrid 35+65 Aggressive Index';
    if (/debt.?oriented/.test(k)) return 'CRISIL Hybrid 85+15 Conservative Index';
    return 'Nifty 500 - TRI';
  }
  const liveBench = (cat: string): string => {
    const bucket = /^(Corporate Bond|Dynamic Bond|Liquid|Short Duration|Gilt Fund|Liquid Fund)$/.test(cat) ? 'Debt MF' : /gold|silver/i.test(cat) ? 'Commodity MF' : 'Equity MF';
    return BENCH_FILE[cat] ?? liveBenchmarkFor(cat, bucket);
  };
  type BEntry = { id: string; kind: string; lookup: string; live: string; now: string | null; reason: string };
  const BENTRIES = (JSON.parse(readFileSync('app/src/engine/classify/parity-ledger.json', 'utf8')) as { benchmarkEntries: BEntry[] }).benchmarkEntries;
  const PROBES = [...new Set([...BENCHMARK_ROWS.map((r) => r.category), 'Gold ETF', 'Silver FoF', 'Gilt Fund', 'Liquid Fund', 'Arbitrage Fund', 'International Fund', 'Value Fund', 'Contra Fund'])];

  test('benchmark parity: every one of the 36 rows and the probes either agrees with the live page or is a ledger entry', () => {
    assert.equal(BENCHMARK_ROWS.length, 36);
    const differing = new Set<string>();
    for (const c of PROBES) {
      const now = benchmarkOf(c);
      const live = liveBench(c);
      const same = now.benchmark !== null && indexKey(now.benchmark) === indexKey(live);
      if (!same) {
        differing.add(c);
        const e = BENTRIES.find((x) => x.lookup === c);
        assert.ok(e, `unlisted benchmark difference: ${c} (live ${live}, now ${now.benchmark})`);
        assert.equal(e.live, live, `${c}: ledger live value`);
        assert.equal(e.now, now.benchmark, `${c}: ledger now value`);
        assert.ok(e.reason.length > 20);
      }
    }
    for (const e of BENTRIES.filter((x) => !x.lookup.startsWith('('))) assert.ok(differing.has(e.lookup), `stale benchmark entry ${e.id}`);
  });
  test('the fall-through entry is true: an unlisted category gets none here and the live page gives Nifty 500', () => {
    const r = benchmarkOf('Credit Risk Fund');
    assert.equal(r.benchmark, null);
    assert.equal(liveBenchmarkFor('Quantum Fund', 'Equity MF'), 'Nifty 500 - TRI');
    assert.ok(BENTRIES.some((e) => e.lookup === '(any other category)'));
  });
  test('Multi Cap stays undecided (owner question): none, with both indexes named', () => {
    for (const c of ['Multi Cap Fund', 'Multi Cap Funds']) {
      const r = benchmarkOf(c);
      assert.equal(r.benchmark, null);
      assert.ok('reason' in r && /Multicap 50:25:25/.test(r.reason) && /Nifty 500/.test(r.reason));
    }
  });
});
