// covers: E-33 E-38 E-39 CR-0017 D199
// CR-0017 in the new build, the same known answers as the live page's tools/regression/CR-0017-hybrid-ytm-tata-sif.js:
//   1. the average yield and modified duration take hybrid mutual funds at their debt share (the exposure they have in the
//      debt block), pure debt funds in full; a figure the MF Monitor does not give is left out;
//   2. (D199) a hybrid the base file tags Debt is read as a hybrid in the look-through; the base file's tag stays;
//   3. a retirement or children's fund reads its own hybrid record whatever the tag, when the plan words agree;
//   4. a SIF holding that names Tata Mutual Fund is found under the vendor's brand "Titanium" when both names state the
//      same strategy; otherwise blank.
// Part A: made-up names and records, worked by hand. Part B: the committed (public) reference data.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookHoldings, bookRow, committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, planWords, type Block, type LookthroughContext } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { computeDebt } from '../../../app/src/engine/lookthrough/debt.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { scopeAllocation } from '../../../app/src/engine/lookthrough/figures.ts';
import { present } from '../../../app/src/engine/value.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import type { Holding } from '../../../app/src/model/holding.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const v = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);

/* ---- Part A: made-up records ---- */
const perf = (type: string, debt: Record<string, number | null>) => ({ type, sheet: 'S', inception: '2015-01-01', aum: 10, r: {}, mcap: {}, debt });
const db = (w?: number) => ({ sector: { Corporate: 100 }, rating: { AAA: 100 }, issuer: { 'Issuer One': 100 }, ...(w === undefined ? {} : { weight: w }) });
const eq = (w: number) => ({ weight: w, mcap: { 'Large Cap': 100 }, sector: { Banks: 100 }, stocks: [['Stock One', w, 'Large Cap']] });
const BOND = 'Alphazed Corporate Bond Fund-Reg(G)', BAF = 'Betaquil Balanced Advantage Fund-Reg(G)', CON = 'Gammatex Conservative Hybrid Fund-Reg(G)';
const ARB = 'Deltaport Arbitrage Fund-Reg(G)', NOY = 'Epsilonix Aggressive Hybrid Fund-Reg(G)', FOF = 'Zetamark Multi Asset Passive FOF-Reg(G)';
const MF_PERF: Block = {
  [BOND]: perf('debt', { YTM: 7, ModDur: 3, AvgMat: 4 }), [BAF]: perf('hybrid', { YTM: 8, ModDur: 1, AvgMat: 2 }), [CON]: perf('hybrid', { YTM: 9, ModDur: 1, AvgMat: 2 }),
  [ARB]: perf('hybrid', { YTM: 6, ModDur: 0.1, AvgMat: 0.1 }), [NOY]: perf('hybrid', { YTM: null, ModDur: 1, AvgMat: 1 }), [FOF]: perf('hybrid', { YTM: 20, ModDur: 1, AvgMat: 1 }),
};
const HYBRID: Block = { [BAF]: { eq: eq(75), db: db(25) }, [CON]: { eq: eq(25), db: db() }, [ARB]: { eq: eq(60), db: db(40) }, [NOY]: { eq: eq(70), db: db(30) }, [FOF]: { eq: eq(50), db: db(50) } };
const T = { H: 'Titanium Hybrid Long-Short Fund-Reg(G)', Q: 'Titanium Equity Long-Short Fund-Reg(G)', A: 'Titanium Active Asset Allocator Long-Short Fund-Reg(G)' };
const sif = { type: 'sif', sheet: 'S', inception: '2026-06-08', aum: 1, r: {}, mcap: {} };
const SIF_PERF: Block = { [T.H]: sif, [T.Q]: sif, [T.A]: sif, 'Alphazed Hybrid Long-Short Fund-Reg(G)': sif };
const match = buildMatchContext({
  MF_PERF, SIF_PERF, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET: {}, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const ctxA = buildLookthroughContext({ EQUITY_ANALYTICS: {}, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: { [BOND]: db() }, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF, asOn: {} }, match);

let folio = 0;
const hold = (name: string, cr: number, asset: string, cat: string, product = 'Mutual Funds'): BookRow => bookRow({ name, asset, cat, product, mv: cr * CR, folio: `C${++folio}` });
function holdingsA(book: readonly BookRow[]): Holding[] {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  return resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included');
}
function scope(hs: readonly Holding[], ctx: LookthroughContext, perfBlock: Block | null): ScopeLookthrough {
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const)));
  const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' });
  return { equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), perfBlock), allocation: scopeAllocation(items, cmv) } as ScopeLookthrough;
}
const debtA = (book: readonly BookRow[]) => scope(holdingsA(book), ctxA, MF_PERF).debt;
const bond = () => hold(BOND, 4, 'Debt', 'Corporate Bond');
const baf = () => hold(BAF, 10, 'Hybrid', 'Balanced Advantage');

describe('CR-0017 part A: the yield and the duration take hybrids at their debt share (made-up records)', () => {
  test('1. a pure debt fund alone: 7.00% and 3.00 years, as before', () => {
    const d = debtA([bond()]);
    close(v(d.ytm.value), 7); close(v(d.modifiedDuration.value), 3);
    assert.deepEqual([d.ytm.included, d.ytm.hybridIncluded], [1, 0]);
  });
  test('2 and 3. a hybrid at its debt share: (4 x 7 + 10 x 25% x 8) / 6.5 = 7.38%; (4 x 3 + 2.5 x 1) / 6.5 = 2.23 years, over the debt block\'s 6.5', () => {
    const d = debtA([bond(), baf()]);
    close(v(d.ytm.value), 48 / 6.5); close(v(d.exposure), 6.5); close(v(d.ytm.base), 6.5);
    close(v(d.modifiedDuration.value), 14.5 / 6.5);
    assert.deepEqual([d.ytm.included, d.ytm.hybridIncluded, d.modifiedDuration.included, d.modifiedDuration.hybridIncluded], [1, 1, 1, 1]);
  });
  test('4. a book of one hybrid: its own yield and duration', () => {
    const d = debtA([baf()]);
    close(v(d.ytm.value), 8); close(v(d.modifiedDuration.value), 1);
  });
  test('5. a conservative hybrid the base file tags Debt counts once, at its debt share 100 - 25 = 75%: 55 / 7 = 7.86%, 15 / 7 = 2.14 years', () => {
    const d = debtA([bond(), hold(CON, 4, 'Debt', 'Conservative Hybrid')]);
    close(v(d.ytm.value), 55 / 7); close(v(d.modifiedDuration.value), 15 / 7);
    assert.deepEqual([d.ytm.included, d.ytm.hybridIncluded], [1, 1]);
  });
  test('5b. and the ratings, issuers and exposure cover the same 7 Crore; nothing is left out', () => {
    const d = debtA([bond(), hold(CON, 4, 'Debt', 'Conservative Hybrid')]);
    close(v(d.exposure), 7);
    assert.equal(d.contributors.length, 2);
    assert.deepEqual(d.exclusions, []);
  });
  test('5c. whatever its category says (D199); the holding keeps the base file\'s Debt for the asset allocation', () => {
    const hs = holdingsA([hold(CON, 4, 'Debt', 'Savings')]);
    const d = scope(hs, ctxA, MF_PERF).debt;
    close(v(d.ytm.value), 9); close(v(d.exposure), 3);
    assert.equal(hs[0]!.assetClass, 'Debt');
    assert.equal(lookthroughOf(hs[0]!, ctxA).provider, 'hybrid-vendor');
  });
  test('6. an arbitrage fund, a hybrid in this block: (28 + 2 x 6) / 6 = 6.67%, 12.2 / 6 = 2.03 years', () => {
    const d = debtA([bond(), hold(ARB, 5, 'Hybrid', 'Arbitrage')]);
    close(v(d.ytm.value), 40 / 6); close(v(d.modifiedDuration.value), 12.2 / 6);
  });
  test('7. a hybrid with no yield enters the duration only ((12 + 3 x 1) / 7); a fund of funds enters neither', () => {
    const d = debtA([bond(), hold(NOY, 10, 'Hybrid', 'Aggressive Hybrid'), hold(FOF, 10, 'Hybrid', 'Multi Asset')]);
    close(v(d.ytm.value), 7); close(v(d.modifiedDuration.value), 15 / 7);
    assert.deepEqual([d.ytm.hybridIncluded, d.ytm.hybridExcluded, d.modifiedDuration.hybridIncluded, d.modifiedDuration.hybridExcluded], [0, 1, 1, 0]);
    close((d.ytm.value as { coverage?: number }).coverage!, 4 / 7);
  });
  test('8. an AIF of the same name is no mutual fund hybrid', () => {
    close(v(debtA([bond(), baf(), hold(BAF, 10, 'Hybrid', 'Balanced Advantage', 'AIF')]).ytm.value), 48 / 6.5);
  });
  test('9. the note says how many funds of each kind each figure covers, on the screen and in the deck', () => {
    const both = scope(holdingsA([bond(), baf()]), ctxA, MF_PERF);
    const vm = debtVM(both, { unit: 'crore' });
    assert.match(vm.ytm.basis, /: 1 of 1 pure debt fund and 1 of 1 hybrid fund have the figure\. It rests on 6\.50 Crore: the market value of those pure debt funds and the debt share of those hybrid funds\.$/);
    assert.match(debtVM(both, { unit: 'crore', deck: true }).modifiedDuration.basis, /^Weighted by debt exposure over the portfolio's pure debt mutual funds, at their market value, and its hybrid mutual funds, at their debt share/);
    assert.match(debtVM(scope(holdingsA([bond()]), ctxA, MF_PERF), { unit: 'crore' }).ytm.basis, /: 1 of 1 pure debt fund has the figure\./);
  });
});

describe('CR-0017 part A: a Tata SIF by its brand (made-up records)', () => {
  const key = (name: string, product = 'SIF'): string | null => holdingsA([hold(name, 1, 'Hybrid', 'Long-Short Fund', product)])[0]!.instrument?.vendorKey ?? null;
  const cases: Array<[string, string | null]> = [
    ['Titanium Hybrid Long-Short Fund', T.H], ['Tata Titanium Hybrid Long-Short Fund', T.H], ['TATA Titanium SIF - Hybrid Long Short Fund Reg Growth', T.H],
    ['Tata SIF Hybrid Long Short Fund', T.H], ['Tata Titanium Equity Long Short Fund Regular Growth', T.Q], ['Tata Equity Long-Short Fund', T.Q],
    ['Tata Titanium Active Asset Allocator Long Short Fund', T.A], ['Tata SIF', null], ['Tata Titanium SIF', null], ['Tata Equity Ex-Top 100 Long-Short Fund', null],
    ['Tata Sector Rotation Long-Short Fund', null], ['Alphazed Hybrid Long-Short Fund', 'Alphazed Hybrid Long-Short Fund-Reg(G)'],
  ];
  for (const [i, [name, want]] of cases.entries()) test(`${10 + i}. "${name}" -> ${want ?? 'no match (blank, never a guess)'}`, () => assert.equal(key(name), want));
  test('22. a mutual fund is never matched to a SIF', () => assert.ok(!/Titanium/.test(String(key('Tata Hybrid Long Short Fund', 'Mutual Funds')))));
});

/* ---- Part B: the committed reference data ---- */
const ctxB = committedLookthroughContext();
const MF_B = ctxB.sources.MF_PERF;
const real = (rows: Array<Partial<BookRow> & Pick<BookRow, 'name' | 'asset' | 'mv'>>): Holding[] => bookHoldings(xlsx, rows.map((r) => bookRow(r))).filter((h) => h.inclusion.status === 'included');
const ABSL = 'Aditya Birla Sun Life Mutual Fund', ICICI = 'ICICI Prudential Mutual Fund';

describe('CR-0017 part B: the committed reference data', () => {
  test('the book of the ticket: HDFC Corp Bond 4, HDFC Balanced Advantage 10, SBI Conservative Hybrid 4 tagged Debt, ABSL Retirement 50 Plus Debt 2 Crore', () => {
    /* exposure 4 + 10 x 24.3679% + 4 x 75.335% + 2 x 100% = 4 + 2.43679 + 3.0134 + 2 = 11.45019
       yield (4 x 8.23 + 2.43679 x 8.17 + 3.0134 x 8.12 + 2 x 6.2) / 11.45019 = 89.6973823 / 11.45019 = 7.833702%
       duration (4 x 3.44 + 2.43679 x 4.14 + 3.0134 x 1.68 + 2 x 3.13) / 11.45019 = 35.1708226 / 11.45019 = 3.071637 years
       (yields and durations of the monitor of 15 Dec 2026, debt shares of 30 Nov 2026) */
    const hs = real([
      { name: 'HDFC Corp Bond Fund(G)', asset: 'Debt', mv: 4 * CR, amc: 'HDFC Mutual Fund', folio: 'R1' },
      { name: 'HDFC Balanced Advantage Fund(G)', asset: 'Hybrid', mv: 10 * CR, amc: 'HDFC Mutual Fund', folio: 'R2' },
      { name: 'SBI Conservative Hybrid Fund-Reg(G)', asset: 'Debt', mv: 4 * CR, amc: 'SBI Mutual Fund', folio: 'R3' },
      { name: 'Aditya Birla SL Retirement Fund-50 Plus-Debt Plan-Reg(G)', asset: 'Debt', mv: 2 * CR, amc: ABSL, folio: 'R4' },
    ]);
    const d = scope(hs, ctxB, MF_B).debt;
    close(v(d.exposure), 11.45019);
    assert.ok(Math.abs(v(d.ytm.value) - 7.833702) < 5e-7, String(v(d.ytm.value)));
    assert.ok(Math.abs(v(d.modifiedDuration.value) - 3.071637) < 5e-7, String(v(d.modifiedDuration.value)));
    close(v(d.ytm.base), 11.45019);
    assert.deepEqual([d.ytm.included, d.ytm.hybridIncluded], [1, 3]);
    assert.deepEqual(d.exclusions, []);
    assert.deepEqual(hs.map((h) => h.assetClass), ['Debt', 'Hybrid', 'Debt', 'Debt'], 'the base file\'s tags stay');
  });

  test('an arbitrage fund counts at 100 less its shares, as on the live page (the owner, 17 Dec 2026)', () => {
    /* Axis Arbitrage: equity 66.5124, debt and cash 100.1033, short futures -66.6157; weight 10 x (100 - 66.5124)% = 3.34876, beside HDFC Corp Bond 4 Crore
       yield (4 x 8.23 + 3.34876 x 7.72) / 7.34876 = 58.7724272 / 7.34876 = 7.997598%
       duration (4 x 3.44 + 3.34876 x 0.19) / 7.34876 = 14.3962644 / 7.34876 = 1.959006 years
       the debt block itself still counts what stands against the short futures (the ruling of 3 Dec 2026) */
    const d = scope(real([
      { name: 'HDFC Corp Bond Fund(G)', asset: 'Debt', mv: 4 * CR, amc: 'HDFC Mutual Fund', folio: 'R1' },
      { name: 'Axis Arbitrage Fund-Reg(G)', asset: 'Hybrid', mv: 10 * CR, amc: 'Axis Mutual Fund', folio: 'R2' },
    ]), ctxB, MF_B).debt;
    assert.ok(Math.abs(v(d.ytm.value) - 7.997598) < 5e-7, String(v(d.ytm.value)));
    assert.ok(Math.abs(v(d.modifiedDuration.value) - 1.959006) < 5e-7, String(v(d.modifiedDuration.value)));
    close(v(d.ytm.base), 7.34876);
    close(v(d.exposure), 14.01033);
  });

  for (const [name, amc] of [['Aditya Birla SL Bal Bhavishya Yojna-Reg(G)', ABSL], ['Aditya Birla SL Retirement Fund-50-Reg(G)', ABSL],
    ['Aditya Birla SL Retirement Fund-50 Plus-Debt Plan-Reg(G)', ABSL], ['ICICI Pru Retirement Fund-Pure Debt Plan(G)', ICICI]] as const) {
    for (const tag of ['Debt', 'Equity', 'Hybrid']) {
      test(`its own record, tagged ${tag}: ${name}`, () => {
        const h = real([{ name, asset: tag, mv: 10 * CR, amc, cat: 'Solution Oriented' }])[0]!;
        const lt = lookthroughOf(h, ctxB);
        assert.deepEqual([lt.provider, lt.sourceKey, h.instrument?.vendorKey, h.assetClass], ['hybrid-vendor', name, name, tag]);
      });
    }
  }
  test('a plan that holds no equity is not listed as missing from the equity analysis', () => {
    const s = scope(real([{ name: 'ICICI Pru Retirement Fund-Pure Debt Plan(G)', asset: 'Debt', mv: 10 * CR, amc: ICICI }]), ctxB, MF_B);
    assert.deepEqual(s.equity.exclusions, []);
    assert.equal(s.debt.contributors.length, 1);
  });
  const route = (name: string, amc: string, tag: string): string | null => {
    const lt = lookthroughOf(real([{ name, asset: tag, mv: 10 * CR, amc }])[0]!, ctxB);
    return lt.provider === 'hybrid-vendor' ? lt.sourceKey : null;
  };
  test('a base-file spelling finds the same plan', () => {
    assert.equal(route('Aditya Birla Sun Life Retirement Fund - The 50s Plus Debt Plan - Regular - Growth', ABSL, 'Debt'), 'Aditya Birla SL Retirement Fund-50 Plus-Debt Plan-Reg(G)');
  });
  test('another plan of the same fund is never taken: Pure Equity tagged Debt reads its own plan\'s record, never Pure Debt\'s', () => {
    /* the live page leaves it blank (its MF_PERF has no such scheme, so it never tries); the new build reads the scheme's own
       record by its exact name, as it already did for the same holding tagged Hybrid */
    assert.equal(route('ICICI Prudential Retirement Fund - Pure Equity Plan - Growth', ICICI, 'Debt'), 'ICICI Pru Retirement Fund-Pure Equity Plan(G)');
    assert.notEqual(planWords('ICICI Pru Retirement Fund-Pure Equity Plan(G)'), planWords('ICICI Pru Retirement Fund-Pure Debt Plan(G)'));
  });
  test('nor another fund of the same house', () => {
    assert.equal(route('HDFC Retirement Savings Fund - Equity Plan - Growth', 'HDFC Mutual Fund', 'Debt'), null);
  });
  test('plan words: the 50s and the 50s Plus Debt plans differ; abbreviations read as words', () => {
    assert.equal(planWords('Aditya Birla Sun Life Retirement Fund - The 50s Plus Debt Plan'), '50 debt plus');
    assert.equal(planWords('Aditya Birla SL Retirement Fund-50-Reg(G)'), '50');
    assert.equal(planWords('Tata Retirement Sav Fund - Mod Plan(G)'), planWords('Tata Retirement Savings Fund - Moderate Plan'));
  });
  test('Tata SIFs with the committed SIF data: the house name finds the brand; the Direct plan its Regular key', () => {
    const hs = real([
      { name: 'Tata Titanium Hybrid Long-Short Fund', asset: 'Hybrid', mv: CR, product: 'SIF', folio: 'S1' },
      { name: 'Tata Titanium Hybrid Long-Short Fund - Direct Plan - Growth', asset: 'Hybrid', mv: CR, product: 'SIF', folio: 'S2' },
      { name: 'Tata Equity Ex-Top 100 Long-Short Fund', asset: 'Hybrid', mv: CR, product: 'SIF', folio: 'S3' },
    ]);
    assert.deepEqual(hs.map((h) => h.instrument?.vendorKey ?? null), ['Titanium Hybrid Long-Short Fund-Reg(G)', 'Titanium Hybrid Long-Short Fund-Reg(G)', null]);
  });
});
