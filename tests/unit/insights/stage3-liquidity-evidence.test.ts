// covers: E-18 E-39 CIO-E3 insights stage 3 liquidity evidence
// W-227 (review V-206, recheck at 81c2f871, F1 and F2; D265): a holding is placed only on positive evidence of its terms.
// F1: a share matched in the stock reference list only under the market-cap class "Others" (a class that holds unlisted
//     companies too) has no evidence of a listing: not placed, with its reason. Large, Mid and Small Cap matches stay listed.
// F2: the closed-ended name forms "-1140D" (a term in days written NNNND) and a lettered "Series A" go to their maturity or,
//     with no date on file, are not placed; a one-day rate fund ("Nifty 1D Rate") is left alone. A mutual fund matched to no
//     reference data is not placed.
// W-229 (V-206 recheck at 2943c7f1): R1, a match with NO market-cap class (null) is no evidence of a listing either: not
// placed. R2, "Sr" with a number or a roman numeral ("... Fund Sr 13") is a series, closed-ended like "Series".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { liquidityOf, fundMatched, CLOSED, type LiquidityBucket } from '../../../app/src/insights/stage3/liquidity.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';

const bucketsOf = (f: PortfolioFacts): Map<string, { bucket: LiquidityBucket; rule: string }> => {
  const r = liquidityOf(f);
  assert.ok('data' in r);
  return new Map(r.data.placements.map((p) => [p.id.replace(/#1$/, ''), { bucket: p.bucket, rule: p.rule }]));
};
/** Shares matched by the look-through, each with the market-cap class the stock reference list gives it. */
function shares(caps: Record<string, string | null>): PortfolioFacts {
  const f = withDetail(book([], { extra: Object.keys(caps).map((k) => line(k, 1)) }), { holdings: Object.fromEntries(Object.keys(caps).map((k) => [k, { company: [k, 'Bank'] as [string, string] }])) });
  for (const [k, cap] of Object.entries(caps)) {
    const c = f.detail!.holdings[k]!.company;
    if (c.kind === 'value') (c.v as { marketCap: string | null }).marketCap = cap;
  }
  return f;
}
const mf = (key: string, cat: string, cls = 'Debt'): FundSpec => ({ key, cr: 1, cat, cls } as FundSpec);

describe('W-227 F1: a match under the market-cap class "Others" is no evidence of a listing', () => {
  test('"Others" and "Other" are not placed, with the reason; Large, Mid and Small Cap stay "sold on the exchange"', () => {
    const x = bucketsOf(shares({ 'Exchange Holding Co': 'Others', 'Cricket Club Co': 'Other', 'Large Co': 'Large Cap', 'Mid Co': 'Mid Cap', 'Small Co': 'Small Cap' }));
    for (const k of ['Exchange Holding Co', 'Cricket Club Co']) {
      assert.equal(x.get(k)!.bucket, 'not-placed', k);
      assert.match(x.get(k)!.rule, /market-cap class "Others"/);
    }
    for (const k of ['Large Co', 'Mid Co', 'Small Co']) assert.equal(x.get(k)!.bucket, 'market', k);
  });
  test('the share with no match is not placed as before; a share named unlisted keeps "no stated exit"', () => {
    const f = withDetail(book([], { extra: [line('No Match Co', 1), line('Some Co Unlisted', 1)] }), {});
    const x = bucketsOf(f);
    assert.equal(x.get('No Match Co')!.bucket, 'not-placed');
    assert.equal(x.get('Some Co Unlisted')!.bucket, 'no-stated-exit');
  });
});

describe('W-229 R1 and R2: no market-cap class; the "Sr" series', () => {
  test('a share matched with no market-cap class (null or empty) is not placed, with its reason; the fixture share with a class stays listed', () => {
    const x = bucketsOf(shares({ 'No Class Co': null, 'Empty Class Co': '', 'Large Co': 'Large Cap' }));
    for (const k of ['No Class Co', 'Empty Class Co']) {
      assert.equal(x.get(k)!.bucket, 'not-placed', k);
      assert.match(x.get(k)!.rule, /no market-cap class/);
    }
    assert.equal(x.get('Large Co')!.bucket, 'market');
  });
  test('"Sr 13", "Sr. 2" and "Sr XXX" are closed-ended forms; "Sr" without a number and other names are not', () => {
    for (const n of ['ICICI Pru Multiple Yield Fund Sr 13 Plan A', 'Sample Fund Sr. 2-Reg(G)', 'Sample Dual Fund Sr XXX-Reg(G)', 'Sample Fund-Sr 4(G)']) assert.ok(CLOSED.test(n), n);
    for (const n of ['Sample Senior Citizen Fund', 'Sample Sr Citizen Savings Fund', 'Sample Srinivasa Fund', 'Sample Sri Lakshmi Fund', 'Sample SriVari Fund', 'Sample Opportunities Fund-Reg(G)']) assert.ok(!CLOSED.test(n), n);
  });
  test('the "Sr 13" fund matched to the reference data (as the test helper keys it) is not placed in a week bucket', () => {
    const k = 'ICICI Pru Multiple Yield Fund Sr 13 Plan A';
    const x = bucketsOf(book([mf(k, 'Hybrid', 'Hybrid')]));
    assert.notEqual(x.get(k)!.bucket, 'week');
    assert.equal(x.get(k)!.bucket, 'not-placed');
    assert.match(x.get(k)!.rule, /closed-ended/);
  });
});

describe('W-227 F2: closed-ended name forms and unmatched mutual funds', () => {
  test('"-1140D" and "Series A" are closed-ended forms; "1D Rate" and plain names are not', () => {
    for (const n of ['HDFC Housing Opportunities Fund-1140D November 2017(1)', 'Nippon India Capital Builder Fund IV-Series A', 'Sample FMP-367D-Reg(G)', 'Sample Fund Series B-Reg(G)']) assert.ok(CLOSED.test(n), n);
    for (const n of ['Nippon India Nifty 1D Rate Liquid ETF(G)', 'nifty 1d rate index', 'Sample Opportunities Fund-Reg(G)', 'Sample Arbitrage Fund(D)']) assert.ok(!CLOSED.test(n), n);
  });
  test('the two forms with no maturity date on file are not placed; with a year in the name, held to it', () => {
    const fhd = 'HDFC Housing Opportunities Fund-1140D November 2017(1)';
    const cb = 'Nippon India Capital Builder Fund IV-Series A';
    const dated = 'Sample Fixed Term Fund-1100D 2029-Reg(G)';
    const open = 'Sample Short Term Fund-Reg(G)';
    const x = bucketsOf(withDetail(book([mf(fhd, 'Thematic', 'Equity'), mf(cb, 'Multi Cap', 'Equity'), mf(dated, 'Debt'), mf(open, 'Short Duration')]), {}));
    assert.equal(x.get(fhd)!.bucket, 'not-placed');
    assert.equal(x.get(cb)!.bucket, 'not-placed');
    assert.match(x.get(cb)!.rule, /locked until its maturity/);
    assert.equal(x.get(dated)!.bucket, 'to-date');
    assert.equal(x.get(open)!.bucket, 'week');
  });
  test('a mutual fund matched to no reference data ("name:" key or none) is not placed; a matched one stays within a week', () => {
    const f = withDetail(book([mf('Matched Large Cap Fund', 'Large Cap Fund', 'Equity')], { extra: [line('Sample Unknown Opportunities Fund', 0.1088, 'MF')] }), {});
    const unmatchedByName = { ...f.holdings[0]!, id: 'u2', name: 'Another Unknown Fund', fundKey: 'name:Another Unknown Fund' };
    const g: PortfolioFacts = { ...f, holdings: [...f.holdings, unmatchedByName] };
    assert.equal(fundMatched(f.holdings[0]!), true);
    assert.equal(fundMatched(unmatchedByName), false);
    const x = bucketsOf(g);
    assert.equal(x.get('Matched Large Cap Fund')!.bucket, 'week');
    for (const k of ['Sample Unknown Opportunities Fund', 'u2']) {
      assert.equal(x.get(k)!.bucket, 'not-placed', k);
      assert.match(x.get(k)!.rule, /matched to no reference data/);
    }
  });
});

describe('W-227 after the merge of stage 2 (W-217): a rating bucket not on file is null, never 0', () => {
  test('page 15 gives the ratings row no coverage and names the fields not on file; with every field on file, the coverage', async () => {
    const { coverageOf } = await import('../../../app/src/insights/stage3/methodology.ts');
    const base = withDetail(book([mf('Sample Debt Fund', 'Short Duration')]), {});
    const dq = (notRatedCr: number | null, notOnFile?: string[]) => ({ ...base, stage2: { debtQuality: { kind: 'value', unit: 'cr', prov: { sources: ['TEST'], method: 'hand-built' }, v: { exposureCr: 10, creditCr: 8, highGradeCr: 6, unratedCr: 1, lowerGradeCr: 1, groups: [], inDefaultCr: 0, unmappedCr: 0.5, notRatedCr, ...(notOnFile ? { notOnFile } : {}), mapVersion: 't', mapApproved: true } } } } as unknown as PortfolioFacts);
    const rowOf = (f: PortfolioFacts) => coverageOf(f, null).find((r) => r.analysis.startsWith('ratings'))!;
    assert.equal(rowOf(dq(1)).coveredCr, 8.5);
    const missing = rowOf(dq(null, ['notRatedCr']));
    assert.equal(missing.coveredCr, null);
    assert.match(missing.why ?? '', /notRatedCr/);
  });
});
