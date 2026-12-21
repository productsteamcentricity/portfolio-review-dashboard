// covers: E-13 CR-0021
// CR-0021: a fund name reads the same whether an index number is written apart ("Nifty 100") or joined ("Nifty100"), on
// both dashboards, and a holding name that carries numbers of two or more digits takes, in the fuzzy step, only a
// candidate with the same numbers. Known answers read off data/refdata by hand; the agreement of the two dashboards'
// normalisers is checked on every key of the fund universes and on its two spellings. Round 2: one spelling for words
// written several ways, the index-family guard, two pinned names of the owner's list, and the Direct record of the
// holding's own scheme (or a single-plan record) over every fund key of MF_PERF.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../helpers/sheetjs.ts';
import { loadLegacyEngine } from '../helpers/legacy-engine.ts';
import { normalize, normalizeV2, splitIndexNumbers } from '../../app/src/engine/match/normalize.ts';
import { bigNumbers, etfForm, indexFamilies, matchInstrument, NEW_BUILD_MATCHING, sameBigNumbers, sameForm } from '../../app/src/engine/match/instrument.ts';
import { aliasFor } from '../../app/src/engine/match/name-lists.ts';
import { buildMatchContext } from '../../app/src/engine/match/resolve-holdings.ts';
import { resolveInstrument } from '../../app/src/engine/match/crosswalk.ts';
import { directTwin, directTwinIndex, singlePlanFor, singlePlanKey } from '../../app/src/engine/match/rekey.ts';

const block = (n: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', `${n}.json`), 'utf8')) as Record<string, unknown>;
const N = (s: string): string => normalize(s).join(' ');
/** The two spellings the measurement uses: a joined number written apart, and an index number written joined. */
const apart = (s: string): string => s.replace(/([A-Za-z]{2,})(\d{2,})/g, '$1 $2');
const joined = (s: string): string => s.replace(/\b(Nifty|Sensex|BSE|Midcap|Smallcap|Next|Nasdaq|Top|Momentum|Quality|Value|Alpha|LargeMidcap|Microcap|MidSmallcap|Bharat|CPSE|PSU|S&P|Total Market|Bank|IT|Auto)\s+(\d{2,4})\b/g, '$1$2');

describe('CR-0021: the normaliser reads letters followed by digits as two words', () => {
  test('joined and apart spellings are one normalised name', () => {
    for (const [a, b] of [['Nifty100', 'Nifty 100'], ['Midcap150', 'Midcap 150'], ['Next50', 'Next 50'], ['BSE500', 'BSE 500'], ['Momentum50', 'Momentum 50'], ['SDL2027', 'SDL 2027']]) {
      assert.equal(N(a!), N(b!), a);
    }
    assert.deepEqual(normalize('Bandhan Nifty100 Low Volatility 30 Index Fund(G)-Direct Plan'), ['bandhan', 'nifty', '100', 'low', 'volatility', '30', 'index', 'fund']);
    assert.equal(N('Bandhan Nifty 100 Low Volatility 30 Index Fund Direct'), N('Bandhan Nifty100 Low Volatility 30 Index Fund(G)-Direct Plan'));
  });
  test('digits followed by letters, and numbers alone, stay as they are', () => {
    assert.equal(splitIndexNumbers('retirement fund 30s 3p 1d 10y 360 one'), 'retirement fund 30s 3p 1d 10y 360 one');
    assert.equal(N('Aditya Birla SL Retirement Fund-30s Plan'), 'aditya birla sl retirement fund 30s');
  });
  test('the second normaliser already reads both spellings alike', () => {
    assert.deepEqual(normalizeV2('Bandhan Nifty100 Low Volatility 30 Index Fund'), normalizeV2('Bandhan Nifty 100 Low Volatility 30 Index Fund'));
  });
});

describe('CR-0021: the fuzzy step takes only a record with the same numbers', () => {
  test('bigNumbers and the guard', () => {
    assert.equal(bigNumbers(normalize('Nifty 500 Momentum 50 Index Fund')), '50 500');
    assert.equal(bigNumbers(normalize('Nifty 1D Rate Liquid ETF')), '');
    assert.equal(sameBigNumbers(normalize('Nifty 500 Momentum 50'), normalize('Nifty 50')), false);
    assert.equal(sameBigNumbers(normalize('Smallcap 250 Momentum Quality'), normalize('Nifty Bank Index')), false);
    assert.equal(sameBigNumbers(normalize('Nifty Momentum Index'), normalize('Nifty 200 Momentum 30')), true);
  });
  for (const [label, opts] of [['legacy port', undefined], ['new build regime', NEW_BUILD_MATCHING]] as const) {
    test(`a name with numbers never takes a record with other numbers, or with none (${label})`, () => {
      assert.equal(matchInstrument('Zeta Nifty 500 Momentum 50 Index Fund', '', ['Zeta Nifty 50 Index Fund-Reg(G)'], undefined, opts), null);
      assert.equal(matchInstrument('Zeta Nifty 100 Low Volatility 30 Index Fund', '', ['Zeta Nifty Alpha Low Volatility 30 Index Fund-Reg(G)'], undefined, opts), null);
      assert.equal(matchInstrument('Zeta Nifty Smallcap 250 Momentum Quality Index Fund', '', ['Zeta Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)', 'Zeta Nifty Bank Index Fund-Reg(G)'], undefined, opts), null);
      assert.equal(matchInstrument('Zeta Nifty500 Momentum50 Index Fund Regular', '', ['Zeta Nifty 50 Index Fund-Reg(G)', 'Zeta Nifty 500 Momentum 50 Index Fund-Reg(G)'], undefined, opts), 'Zeta Nifty 500 Momentum 50 Index Fund-Reg(G)');
    });
  }
  test('a name without such a number is unaffected (legacy port)', () => {
    assert.equal(matchInstrument('Zeta Nifty Momentum Index Fund', '', ['Zeta Nifty 200 Momentum 30 Index Fund-Reg(G)']), 'Zeta Nifty 200 Momentum 30 Index Fund-Reg(G)');
  });
});

describe('CR-0021: the index fund of the Performance Sheet on the new dashboard', () => {
  test('both spellings read the fund\'s own Regular and Direct records', () => {
    const ctx = buildMatchContext({ MF_PERF: block('MF_PERF'), SIF_PERF: block('SIF_PERF'), AIF_PERF: block('AIF_PERF'), PMS_PERF: block('PMS_PERF'), STOCK_RET: block('STOCK_RET'), FUND_RANKS_CODES: block('FUND_RANKS_CODES'), PRODUCT_CLASS_RULES: block('PRODUCT_CLASS_RULES'), OWNER_FUND_ALIASES: JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'fund-aliases.json'), 'utf8')) });
    const direct = Object.keys(block('MF_PERF_DIRECT'));
    for (const name of ['Bandhan Nifty 100 Low Volatility 30 Index Fund Direct', 'Bandhan Nifty100 Low Volatility 30 Index Fund - Regular Plan - Growth']) {
      const k = resolveInstrument({ name, amc: 'Bandhan Mutual Fund' }, ctx.universes.MF!, ctx.crosswalk, ctx.options).vendorKey;
      assert.equal(k, 'Bandhan Nifty100 Low Volatility 30 Index Fund-Reg(G)', name);
      const d = directTwin(k!, direct);
      assert.equal(d, 'Bandhan Nifty100 Low Volatility 30 Index Fund(G)-Direct Plan');
      const rec = block('MF_PERF_DIRECT')[d!] as { inception: string; aum: number };
      assert.equal(rec.inception, '2022-10-06');
      assert.ok(Math.abs(rec.aum - 1512.46) < 0.005);
    }
  });
});

describe('CR-0021: the two dashboards agree', () => {
  const { E, REF } = loadLegacyEngine();
  const universes = ['MF_PERF', 'MF_PERF_DIRECT', 'SIF_PERF', 'AIF_PERF', 'EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS', 'MF_RISK'];
  test('the normalisers agree on every key and on its two spellings', () => {
    let n = 0;
    const bad: string[] = [];
    for (const u of universes) for (const k of Object.keys(REF[u] ?? {})) for (const s of new Set([k, apart(k), joined(k)])) {
      n++;
      if (E.normalize(s).join(' ') !== N(s)) bad.push(s);
    }
    assert.ok(n > 7000, `${n} names`);
    assert.deepEqual(bad, []);
  });
  test('the matchers agree on the two spellings of every key that carries an index number (legacy port, same candidates)', () => {
    for (const u of ['MF_PERF', 'MF_PERF_DIRECT', 'MF_RISK']) {
      const keys = Object.keys(REF[u] ?? {});
      const bad: string[] = [];
      const pageCache: Record<string, string[]> = {};
      const portCache = new Map<string, string[]>();
      for (const k of keys) for (const s of new Set([apart(k), joined(k)])) {
        if (s === k) continue;
        const page = E.matchInstrument(s, '', keys, pageCache);
        if (page !== k || matchInstrument(s, '', keys, portCache) !== page) bad.push(`${s} -> ${page}`);
      }
      assert.deepEqual(bad, [], u);
    }
  });
});

describe('CR-0021 round 2', () => {
  const { E, REF } = loadLegacyEngine();
  const D_SPELLINGS: ReadonlyArray<(s: string) => string> = [
    (s) => s.replace(/\bETF\b/g, 'Exchange Traded Fund'), (s) => s.replace(/\bETF\b/g, 'ETFs'), (s) => s.replace(/\bFOF\b/gi, 'FOFs'),
    (s) => s.replace(/\bEqual Weight\b/gi, 'EqualWeight'), (s) => s.replace(/\bLarge (?:& |and )?Mid ?cap\b/gi, 'LargeMidcap'), (s) => s.replace(/\bLarge ?Midcap\b/gi, 'Large & Midcap'),
  ];
  test('one spelling for words written several ways (both normalisers)', () => {
    for (const norm of [normalize, normalizeV2]) {
      const J = (s: string): string => norm(s).join(' ');
      assert.equal(J('X Exchange Traded Fund'), J('X ETF'));
      assert.equal(J('X ETFs'), J('X ETF'));
      assert.equal(J('X FoFs'), J('X FoF'));
      assert.equal(J('X Nifty50 EqualWeight'), J('X Nifty 50 Equal Weight'));
      for (const s of ['X LargeMidcap 250', 'X Large Midcap 250', 'X Large & Mid Cap 250', 'X Large and Mid Cap 250']) assert.equal(J(s), J('X Large & Midcap 250'), s);
    }
    assert.ok(!N('X Large & Mid Cap Fund').includes('largecap'));
    assert.equal(N('X Large Cap Fund'), 'x largecap fund');
  });
  test('the index family (both regimes)', () => {
    assert.equal(indexFamilies(normalize('Tata S&P BSE Sensex Index Fund')), 'bse sensex');
    assert.equal(indexFamilies(normalize('Mirae Asset S&P 500 Top 50 ETF')), 'sp');
    assert.equal(indexFamilies(normalize('Nippon India ETF Hang Seng BeES')), 'hangseng');
    for (const opts of [undefined, NEW_BUILD_MATCHING]) {
      assert.equal(matchInstrument('Zeta NASDAQ Q 50 ETF', '', ['Zeta Nifty 50 ETF'], undefined, opts), null);
      assert.equal(matchInstrument('Zeta Flexi Cap Fund', '', ['Zeta Flexicap Fund-Reg(G)'], undefined, opts), 'Zeta Flexicap Fund-Reg(G)');
    }
  });
  test('two names of the owner\'s list are pinned, as on the live page', () => {
    assert.equal(aliasFor(N('UTI Focused Fund (30 stocks)')), 'UTI Focused Fund-Reg(G)');
    assert.equal(aliasFor(N('Navi Nifty Smallcap 250 Momentum quality index fund')), 'Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)');
  });
  test('a folio number does not count as the fund\'s number (both normalisers)', () => {
    assert.equal(bigNumbers(normalize('Zeta Large Cap Fund Direct Growth Folio No 12345/67')), '');
    assert.equal(E.matchInstrument('Zeta Large Cap Fund Direct Growth Folio 12345', '', ['Zeta Large Cap Fund Direct Growth'], {}), 'Zeta Large Cap Fund Direct Growth');
    assert.equal(matchInstrument('Zeta Large Cap Fund Direct Growth Folio 12345', '', ['Zeta Large Cap Fund Direct Growth']), 'Zeta Large Cap Fund Direct Growth');
  });
  test('single-plan keys', () => {
    assert.equal(singlePlanKey('ICICI Pru Nifty 100 ETF'), true);
    assert.equal(singlePlanKey('SBI NIFTY 1D Rate Liquid ETF(G)'), true);
    assert.equal(singlePlanKey('ICICI Pru Nifty 100 Low Volatility 30 ETF FOF(G)'), false);
    assert.equal(singlePlanKey('HDFC Flexi Cap Fund(G)'), false);
    assert.equal(singlePlanKey('Axis Nifty 100 Index Fund-Reg(G)'), false);
  });
  const universes = ['MF_PERF', 'MF_PERF_DIRECT', 'EQUITY_ANALYTICS', 'MF_RISK'];
  test('the two normalisers agree on every key written in each of the other spellings', () => {
    const bad: string[] = [];
    let n = 0;
    for (const u of universes) for (const k of Object.keys(REF[u] ?? {})) for (const f of D_SPELLINGS) { const s = f(k); if (s === k) continue; n++; if (E.normalize(s).join(' ') !== N(s)) bad.push(s); }
    assert.ok(n > 1000, `${n} names`);
    assert.deepEqual(bad, []);
  });
  test('the new dashboard: every fund key of MF_PERF, as written, apart and joined, reads a Direct record of its own scheme or none', () => {
    const ctx = buildMatchContext({ MF_PERF: block('MF_PERF'), SIF_PERF: block('SIF_PERF'), AIF_PERF: block('AIF_PERF'), PMS_PERF: block('PMS_PERF'), STOCK_RET: block('STOCK_RET'), FUND_RANKS_CODES: block('FUND_RANKS_CODES'), PRODUCT_CLASS_RULES: block('PRODUCT_CLASS_RULES'), OWNER_FUND_ALIASES: JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'fund-aliases.json'), 'utf8')) });
    const MFP = block('MF_PERF') as Record<string, { aum?: unknown; inception?: unknown }>;
    const idx = directTwinIndex(Object.keys(block('MF_PERF_DIRECT')));
    const T = (s: string): string => N(s.replace(/[(]adjusted[)]/gi, ' '));
    const bad: string[] = [];
    let n = 0;
    for (const k of Object.keys(MFP)) {
      const r = MFP[k]!;
      if (r.aum == null && !r.inception) continue;
      for (const name of new Set([k, apart(k), joined(k)])) {
        n++;
        const reg = resolveInstrument({ name, amc: '' }, ctx.universes.MF!, ctx.crosswalk, ctx.options).vendorKey ?? null;
        const dir = reg ? directTwin(reg, idx) ?? (singlePlanFor(name, reg) ? reg : null) : null;
        if (reg !== null && T(reg) !== T(k)) bad.push(`regular ${name} -> ${reg}`);
        if (dir !== null && T(dir) !== T(k)) bad.push(`direct ${name} -> ${dir}`);
      }
    }
    assert.equal(n, 2525);
    assert.deepEqual(bad, []);
  });
});

describe('CR-0021 round 4', () => {
  const F1: ReadonlyArray<readonly [string, string, string]> = [
    ['Mirae Asset Nifty 100 ESG Sector Leaders', 'Mirae Asset Nifty 100 ESG Sector Leaders FoF-Reg(G)', 'Mirae Asset Nifty 100 ESG Sector Leaders FoF(G)-Direct Plan'],
    ['Motilal Oswal Nasdaq 100', 'Motilal Oswal Nasdaq 100 FOF-Reg(G)', 'Motilal Oswal Nasdaq 100 FOF(G)-Direct Plan'],
    ['Axis Silver', 'Axis Silver FoF-Reg(G)', 'Axis Silver FoF(G)-Direct Plan'],
    ['Aditya Birla SL Gold', 'Aditya Birla SL Gold Fund-Reg(G)', 'Aditya Birla SL Gold Fund(G)-Direct Plan'],
    ['Axis Gold', 'Axis Gold Fund-Reg(G)', 'Axis Gold Fund(G)-Direct Plan'],
    ['Kotak Gold', 'Kotak Gold Fund(G)', 'Kotak Gold Fund(G)-Direct Plan'],
    ['SBI Gold', 'SBI Gold Fund-Reg(G)', 'SBI Gold Fund(G)-Direct Plan'],
  ];
  const SUFFIX = [' -Reg(G)', ' (G)', ' - Direct Plan', ' - Regular Plan - Growth', ' Direct Growth'];
  test('the form: an ETF record only for a name that says ETF; such a name, unless a fund of funds, only an ETF record', () => {
    assert.equal(etfForm(normalize('Zeta Gold ETF')), true);
    assert.equal(etfForm(normalize('Zeta Gold ETF FoF')), false);
    assert.equal(sameForm(normalize('Zeta Gold -Reg(G)'), normalize('Zeta Gold ETF')), false);
    assert.equal(sameForm(normalize('Zeta Gold ETF'), normalize('Zeta Gold Fund')), false);
    assert.equal(sameForm(normalize('Zeta Gold ETF FoF'), normalize('Zeta Gold ETF')), true);
    for (const opts of [undefined, NEW_BUILD_MATCHING]) assert.equal(matchInstrument('Zeta Gold -Reg(G)', '', ['Zeta Gold ETF', 'Zeta Gold Fund-Reg(G)'], undefined, opts), 'Zeta Gold Fund-Reg(G)');
  });
  test('a fund of ETFs is not an ETF (both normalisers agree)', () => {
    const n = 'Motilal Oswal Developed Market Ex US ETFs Overseas Equity Passive FOF - Regular Plan - Growth';
    assert.ok(normalize(n).includes('etfs') && !normalize(n).includes('etf'));
    assert.ok(normalize('X Gold ETFs').includes('etf'));
    const { E } = loadLegacyEngine();
    for (const s of [n, 'X Gold ETFs', 'X Exchange Traded Funds FoF', 'X Multi - Cap Fund']) assert.equal(N(s), E.normalize(s).join(' '), s);
  });
  test('V-193 F1: 35 spellings of 7 schemes read their own Regular record and their own Direct plan on the new dashboard', () => {
    const ctx = buildMatchContext({ MF_PERF: block('MF_PERF'), SIF_PERF: block('SIF_PERF'), AIF_PERF: block('AIF_PERF'), PMS_PERF: block('PMS_PERF'), STOCK_RET: block('STOCK_RET'), FUND_RANKS_CODES: block('FUND_RANKS_CODES'), PRODUCT_CLASS_RULES: block('PRODUCT_CLASS_RULES'), OWNER_FUND_ALIASES: JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'fund-aliases.json'), 'utf8')) });
    const idx = directTwinIndex(Object.keys(block('MF_PERF_DIRECT')));
    const bad: string[] = [];
    for (const [stem, reg, dir] of F1) for (const sfx of SUFFIX) {
      const r = resolveInstrument({ name: stem + sfx, amc: '' }, ctx.universes.MF!, ctx.crosswalk, ctx.options).vendorKey ?? null;
      const d = r ? directTwin(r, idx) ?? (singlePlanFor(stem + sfx, r) ? r : null) : null;
      if (r !== reg || d !== dir) bad.push(`${stem + sfx} -> ${r} / ${d}`);
    }
    assert.deepEqual(bad, []);
  });
  test('single-plan fallback: only for a name that states no plan or reads as an ETF', () => {
    assert.equal(singlePlanFor('Zeta Gold -Reg(G)', 'Zeta Gold ETF'), false);
    assert.equal(singlePlanFor('Zeta Gold ETF - Regular Plan', 'Zeta Gold ETF'), true);
    assert.equal(singlePlanFor('Zeta Gold', 'Zeta Gold ETF'), true);
  });
});
