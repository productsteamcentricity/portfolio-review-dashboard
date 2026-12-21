// covers: CR-0020 D257 CIO-D6 insights stage 2 index tracking
// W-208 round 5: CIO-D6, how an index fund or ETF tracks its index, on small synthetic books read by hand. The index is
// identified from the scheme's name against the index returns table (the longest name, word for word); the tracking
// difference of each period is the fund's return minus the index's total return, in basis points, same date; a finding when
// a fund of at least 1% of the book trails by more than its own expense ratio plus 25 basis points on both periods.
// Known answers: a plain index fund that trails (finding), one within its fee (silent), an ETF read on its NAV (caveat), a
// fund under a year old (no three-year return: one period only, no finding), a smart-beta index (read against its own
// factor index, not the broad market), "Nifty 50" never read inside "Nifty 500", an index whose return is not on file, a
// price-only index, and returns of different dates: each a named gap, never a blank.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withStage2Facts } from '../../helpers/insight-stage2.ts';
import { CIO_D6, d6Rows, indexOfScheme, nameWords, type D6Figures } from '../../../app/src/insights/tests/cio-d6.ts';
import { trackingTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { runStage2Insights, runAllInsights } from '../../../app/src/insights/run-all.ts';
import { stage2Pages } from '../../../app/src/insights/pages-stage2.ts';
import { lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
import { printPage } from '../../../app/src/insights/language/pages-text.ts';
import type { IndexReturnLine, PortfolioFacts } from '../../../app/src/insights/facts.ts';

const IX: Array<[string, number | null, number | null]> = [
  ['NIFTY 50 - TRI', 10.0, 12.0], ['NIFTY 500 - TRI', 11.0, 14.0], ['Nifty Midcap 150 - TRI', 20.0, 22.0], ['NIFTY Midcap150 Quality 50 - TRI', 15.0, 18.0],
  ['Nifty Smallcap 250 - TRI', null, 20.0], ['BSE 100', 9.0, 11.0],
];
const lines = (): IndexReturnLine[] => IX.map(([name, r1y, r3y], i) => ({ key: `ix${i}`, name, totalReturn: /tri/i.test(name), r1y, r3y }));
// funds: [key, cr, passive, ter (Regular, Direct), 1Y, 3Y]
const fund = (key: string, cr: number, ter: [number, number] | null, r1y?: number, r3y?: number, extra: Partial<FundSpec> = {}): FundSpec => ({
  key, cr, cat: 'Index Funds', passive: true, ...(ter ? { ter } : {}), perf: { bench: null, ...(r1y === undefined ? {} : { r1y }), ...(r3y === undefined ? {} : { r3y }) }, ...extra,
});
const bookOf = (funds: FundSpec[], asOf?: string): PortfolioFacts => withStage2Facts(book([...funds, { key: 'Active', cr: 100 - funds.reduce((t, f) => t + f.cr, 0), cat: 'Flexi Cap' }]),
  { indexReturns: { ...(asOf === undefined ? {} : { asOf }), indexes: IX } });

describe('CIO-D6 index identification', () => {
  test('the longest index name, word for word, in the scheme name', () => {
    const at = (n: string): string | null => { const r = indexOfScheme(n, lines()); return 'index' in r ? r.index.name : null; };
    assert.equal(at('UTI Nifty 50 Index Fund-Reg(G)'), 'NIFTY 50 - TRI');
    // "Nifty 500" is not "Nifty 50" plus a digit: words, not characters
    assert.equal(at('Motilal Oswal Nifty 500 Index Fund-Reg(G)'), 'NIFTY 500 - TRI');
    // "Midcap150" and "Midcap 150" are the same words; the quality index is longer than the plain one
    assert.equal(at('DSP Nifty Midcap 150 Quality 50 Index Fund-Reg(G)'), 'NIFTY Midcap150 Quality 50 - TRI');
    assert.equal(at('Some Nifty Midcap 150 Index Fund'), 'Nifty Midcap 150 - TRI');
    assert.equal(at('360 ONE Silver ETF'), null);
    assert.deepEqual(nameWords('Midcap150 & Quality'), ['midcap', '150', 'and', 'quality']);
  });
});

describe('CIO-D6 known answers', () => {
  test('a plain index fund that trails beyond its fee on both periods: a finding with the rupees of the three-year gap', () => {
    // 1Y 9.0 against 10.0 = -100 bp; 3Y 10.8 against 12.0 = -120 bp; own ratio (Regular) 50 bp; 50 + 25 = 75 < 100 and 120
    // rupees: 5 Cr x (120 - 50) bp = Rs 3,50,000 a year
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)]);
    const r = CIO_D6.evaluate(f);
    assert.equal(r.kind, 'findings');
    const x = (r as { findings: Array<{ figures: D6Figures }> }).findings[0]!.figures;
    assert.deepEqual(x.rows[0]!.td, { '1Y': { bp: -100 }, '3Y': { bp: -120 } });
    assert.deepEqual(x.rows[0]!.trails, ['1Y', '3Y']);
    assert.equal(x.rupeesPerYear, 350000);
  });
  test('within its fee plus the margin: silent (1Y -60 bp, 3Y -70 bp against 50 + 25 = 75)', () => {
    assert.equal(CIO_D6.evaluate(bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.4, 11.3)])).kind, 'silent');
  });
  test('one period only is not "more than one period": silent (3Y -120 bp, 1Y -60 bp)', () => {
    assert.equal(CIO_D6.evaluate(bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.4, 10.8)])).kind, 'silent');
  });
  test('an ETF is read on its NAV (caveat), its one plan\'s ratio', () => {
    // ETF ratio 10 bp (no Direct plan): 1Y -50, 3Y -60 bp, both beyond 10 + 25 = 35
    const f = bookOf([fund('Nippon Nifty 50 ETF', 4, [10, 10], 9.5, 11.4, { product: 'ETF' })]);
    const r = CIO_D6.evaluate(f) as { kind: 'findings'; findings: Array<{ figures: D6Figures }> };
    assert.equal(r.kind, 'findings');
    assert.ok(r.findings[0]!.figures.caveats.some((c) => c.code === 'etf-read-on-nav'));
  });
  test('a fund under a year old has no three-year return: that period is a named gap and one period cannot fire', () => {
    const f = bookOf([fund('New Nifty 50 Index', 5, [50, 20], 8.0)]);
    const row = d6Rows(f)![0]!;
    assert.deepEqual(row.td['3Y'], { why: 'fund-return-not-on-file' });
    assert.equal(CIO_D6.evaluate(f).kind, 'silent');
  });
  test('a smart-beta index fund is read against its own factor index, not the broad market', () => {
    // against Nifty Midcap150 Quality 50 (15.0, 18.0): 14.9 and 17.9 = -10 bp each, within 40 + 25; against the broad Nifty
    // Midcap 150 (20.0, 22.0) it would have been -510 and -410 bp: never used
    const f = bookOf([fund('DSP Nifty Midcap 150 Quality 50 Index', 5, [40, 15], 14.9, 17.9)]);
    const row = d6Rows(f)![0]!;
    assert.equal(row.index, 'NIFTY Midcap150 Quality 50 - TRI');
    assert.equal(row.smartBeta, true);
    assert.deepEqual(row.td, { '1Y': { bp: -10 }, '3Y': { bp: -10 } });
    assert.equal(CIO_D6.evaluate(f).kind, 'silent');
  });
  test('named gaps: index return not on file, a price-only index, a name with no index, different dates', () => {
    const f = bookOf([fund('SBI Nifty Smallcap 250 Index', 3, [60, 30], 9.0, 18.0), fund('ICICI BSE 100 Index', 2, [50, 20], 8.0, 10.0), fund('360 ONE Silver ETF', 2, [40, 40], 5.0)]);
    const rows = d6Rows(f)!;
    const by = (k: string) => rows.find((r) => r.fund === k)!;
    assert.deepEqual(by('SBI Nifty Smallcap 250 Index').td, { '1Y': { why: 'index-return-not-on-file' }, '3Y': { bp: -200 } });
    assert.deepEqual(by('ICICI BSE 100 Index').td, { '1Y': { why: 'index-price-only' }, '3Y': { why: 'index-price-only' } });
    assert.deepEqual(by('360 ONE Silver ETF').td['1Y'], { why: 'index-not-identified' });
    const late = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], '2026-10-31');
    assert.deepEqual(d6Rows(late)![0]!.td['1Y'], { why: 'dates-differ' });
    // the table: every gap a code with its reason listed once
    const tb = trackingTable(f)!;
    assert.ok(tb.reasons && tb.reasons.length >= 3);
    for (const r of tb.rows) for (const c of Object.values(r.cells)) if ('gap' in c) assert.ok(tb.reasons!.some((x) => x.code === c.code && x.text === c.gap));
  });
  test('the page: one D6 item on Fund quality and risk, lint clean', () => {
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)]);
    const s2 = runStage2Insights(f);
    const pages = stage2Pages({ run: runAllInsights(f), stage2: s2, facts: f });
    const q = printPage(pages.find((p) => p.id === 'quality')!.text);
    assert.ok(q.includes('UTI Nifty 50 Index trails its index, NIFTY 50 - TRI, by 100 basis points over one year and 120 basis points a year over three, against its own expense ratio of 50 basis points.')
      || q.includes('Against NIFTY 50 - TRI, UTI Nifty 50 Index is 100 basis points behind over one year and 120 basis points a year over three, while its own expense ratio is 50 basis points.'), q);
    assert.deepEqual(lintStage2Pages(pages, s2.flatMap((r) => (r.kind === 'fired' ? r.findings : []))).map((l) => `${l.finding.rule}: ${l.finding.message}`), []);
  });
});
