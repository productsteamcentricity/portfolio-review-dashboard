// covers: E-31 E-32 KI-054
// CR-0026: on the new dashboard the Direct list reads the Direct record of the holding's own name (match/direct-own.ts)
// for a mutual fund that has no Regular record, and for one whose Regular record has no Direct twin and no single plan,
// as the live page's directOwnKey does (CR-0021, rule 4); and "Banking and PSU" reads the same with and without the word
// Debt. The reference blocks are the committed ones; the figures of the invented books are invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { FundRow, PerformanceResult, PerformanceSources, PerfRecord } from '../../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { parseProductClassRules } from '../../../app/src/engine/match/product-class.ts';
import { directOwnByName, directOwnIndex, directOwnOptions } from '../../../app/src/engine/match/direct-own.ts';
import { buildMatchContext } from '../../../app/src/engine/match/resolve-holdings.ts';
import { resolveInstrument } from '../../../app/src/engine/match/crosswalk.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';

const MFP = refdataBlock('MF_PERF') as Record<string, PerfRecord>;
const MFD = refdataBlock('MF_PERF_DIRECT') as Record<string, PerfRecord>;
const ix = directOwnIndex(Object.keys(MFD), Object.keys(MFP));
const opts = directOwnOptions([Object.keys(MFP), Object.keys(refdataBlock('SIF_PERF') ?? {}), Object.keys(refdataBlock('AIF_PERF') ?? {})]);
const own = (name: string, regular: string | null = null): string | null => directOwnByName(name, ix, opts, regular);

describe('CR-0026: the Direct record of the holding\'s own name', () => {
  test('a Direct-plan scheme with no Regular record reads its own Direct plan (review V-193 B1)', () => {
    assert.equal(own('HDFC Retirement Savings Fund - Hybrid Equity Plan - Direct Plan - Growth'), 'HDFC Retirement Fund-Hybrid-Equity Plan(G)-Direct Plan');
    assert.equal(own('HDFC Retirement Savings Fund - Equity Plan - Direct Plan - Growth'), 'HDFC Retirement Fund-Equity Plan(G)-Direct Plan');
    assert.equal(own('HDFC RETIREMENT SAVINGS FUND - HYBRID - EQUITY PLAN - DIRECT PLAN - GROWTH'), 'HDFC Retirement Fund-Hybrid-Equity Plan(G)-Direct Plan');
  });
  test('never another scheme: a retirement plan is never the house\'s Equity Savings Fund; a numbered series is not the first fund', () => {
    for (const n of ['HDFC Retirement Savings Fund - Debt Plan - Direct Plan - Growth', 'ICICI Pru Healthcare Fund II-(G)']) {
      const k = own(n);
      assert.ok(k === null || !/equity savings|healthcare fund\(g\)/i.test(k), `${n} -> ${k}`);
    }
    assert.equal(own('ICICI Pru Healthcare Fund II-(G)'), null);
  });
  test('a name that is the Regular table\'s ETF is that ETF, not a Direct key (no Direct record)', () => {
    assert.equal(own('Axis Gold'), null);
    assert.equal(own('Aditya Birla SL Nifty Bank'), null);
  });
  test('with a Regular record: the record competes, and a sub-plan the Direct table holds by name is read', () => {
    assert.equal(own('Aditya Birla SL Gilt Fund(G)-Instant Gain-Direct Plan', 'Aditya Birla SL Gilt Fund-Reg(G)'), 'Aditya Birla SL Gilt Fund(G)-Instant Gain-Direct Plan');
    assert.equal(own('Alpha Unknown Fund - Direct Plan - Growth'), null);
  });
  test('review V-205 F1: a children\'s scheme keeps the word Savings: "Children\'s Gift Fund-Savings" never reads "Children\'s Fund"', () => {
    /* the review's 26 spellings, and the same in upper case */
    const base = ["HDFC Children's Gift Fund-Savings(Lock In)", "HDFC Children's Gift-Savings(Lock In)"];
    const tails = ['', '-Direct Plan', '-Reg(G)', '(G)-Direct Plan', ' - Regular Plan - Growth', ' - Direct Plan - Growth', ' Regular Growth', ' Direct Growth', ' - Growth Option', ' Growth', ' - Direct - Growth'];
    const mixed = base.flatMap((b) => tails.map((t) => b + t));
    const names = [...mixed, ...mixed.map((m) => m.toUpperCase())];
    assert.equal(names.length, 44);
    for (const n of names) assert.equal(own(n), null, n);
    /* the retirement names keep their own record (the word Savings is still dropped after Retirement) */
    assert.equal(own('HDFC Retirement Savings Fund - Equity Plan - Direct Plan - Growth'), 'HDFC Retirement Fund-Equity Plan(G)-Direct Plan');
  });
  test('a former name in brackets is not looked up', () => {
    assert.equal(own('Zeta Fund (Formerly Known as HDFC Retirement Savings Fund - Equity Plan) - Direct Plan - Growth'), null);
  });
});

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, key: string | null, assetClass = 'Hybrid'): Holding {
  n += 1;
  return {
    id: `d${n}`, instrumentName: name, product: 'Mutual Funds', assetClass, categoryLabel: 'Retirement Fund', inclusion: { status: 'included' },
    clientId: 'c1', clientLabel: null, cmv: { kind: 'value', v: 1, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const src = (): PerformanceSources => ({
  MF: MFP, MF_DIRECT: MFD, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH: {},
  asOn: { MF: day(20757), MF_DIRECT: day(20757), BENCH: day(20757) }, rules: RULES,
} as unknown as PerformanceSources);
const rows = (p: PerformanceResult, list: 'regular' | 'direct'): FundRow[] => (p[list] ?? []).filter((b) => b.key.endsWith(' MF')).flatMap((b) => b.groups.flatMap((g) => g.funds));

describe('CR-0026: the Direct list of the new dashboard', () => {
  const B1 = 'HDFC Retirement Savings Fund - Hybrid Equity Plan - Direct Plan - Growth';
  const B1D = 'HDFC Retirement Fund-Hybrid-Equity Plan(G)-Direct Plan';
  const AF = Object.keys(MFP).find((k) => /^HDFC Flexi Cap Fund/.test(k))!;
  test('a holding with no Regular record: its Direct row is its own Direct plan, at that record\'s figures', () => {
    const p = computePerformance([h(AF, AF, 'Equity'), h(B1, null)], src());
    const d = rows(p, 'direct').find((f) => f.name === B1)!;
    assert.equal(d.key, B1D);
    assert.equal(d.plan, 'direct');
    assert.equal(d.r['1Y']?.kind === 'value' ? d.r['1Y'].v : null, typeof MFD[B1D]!.r?.['1Y'] === 'number' ? MFD[B1D]!.r!['1Y'] : null);
    /* the Regular list is unchanged: no Regular record, the unmatched row */
    const r = rows(p, 'regular').find((f) => f.name === B1)!;
    assert.equal(r.key, null);
  });
  test('a holding with no Regular record and no Direct record of its own: the unmatched row, as before', () => {
    const p = computePerformance([h(AF, AF, 'Equity'), h('Alpha Unknown Retirement Fund - Direct Plan - Growth', null)], src());
    const d = rows(p, 'direct').find((f) => /Alpha Unknown/.test(f.name))!;
    assert.equal(d.key, null);
  });
});

describe('CR-0026: "Banking and PSU" with and without the word Debt (new dashboard)', () => {
  const ctx = buildMatchContext({
    MF_PERF: refdataBlock('MF_PERF'), SIF_PERF: refdataBlock('SIF_PERF'), AIF_PERF: refdataBlock('AIF_PERF'), PMS_PERF: refdataBlock('PMS_PERF'),
    STOCK_RET: refdataBlock('STOCK_RET'), FUND_RANKS_CODES: refdataBlock('FUND_RANKS_CODES'), PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES'),
  } as never);
  const R = (name: string): string | null => resolveInstrument({ name, amc: '' }, ctx.universes.MF!, ctx.crosswalk, ctx.options).vendorKey ?? null;
  test('review V-196 F2: "SBI Banking and PSU Fund" reads its own scheme, never the PSU Bank index fund', () => {
    for (const n of ['SBI Banking and PSU Fund', 'SBI Banking & PSU Fund - Regular Plan - Growth', 'SBI Banking and PSU Fund - Direct Plan - Growth', 'SBI Banking and PSU Fund-Reg(G)']) {
      assert.equal(R(n), 'SBI Banking and PSU Debt Fund-Reg(G)', n);
    }
    assert.equal(R('SBI BSE PSU Bank Index Fund - Regular Plan - Growth'), 'SBI BSE PSU Bank Index Fund-Reg(G)');
  });
  test('other houses\' "Banking and PSU Fund" spellings (the vendor\'s expense table) read their own scheme', () => {
    assert.equal(R('UTI Banking & PSU Fund-Reg(G)'), 'UTI Banking & PSU Debt Fund-Reg(G)');
    assert.equal(R('Bandhan Banking and PSU Fund-Reg(G)'), 'Bandhan Banking and PSU Debt Fund-Reg(G)');
  });
});

describe('CR-0026: the option agrees, as for the Direct twin (KI-054)', () => {
  test('an IDCW holding with no Regular record never reads a Growth Direct record', () => {
    assert.equal(own('SBI Retirement Benefit Fund - Aggressive Plan - Direct Plan - Income Distribution cum Capital Withdrawal Option (IDCW)'), null);
    assert.equal(own('SBI Retirement Benefit Fund - Aggressive Plan - Direct Plan - Growth'), 'SBI Retirement Benefit Fund-Aggressive Plan(G)-Direct Plan');
  });
});
