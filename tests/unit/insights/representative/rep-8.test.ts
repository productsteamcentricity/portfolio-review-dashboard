// covers: E-44 E-45 U-22 BR-8.3 CIO-D4 CIO-E2 CIO-H2C representative test portfolio 8 (the owner's section 20)
// Book 8 of tests/fixtures/cio-representative-books.ts (Rs 25 Cr: a gold ETF carries the gain and its benchmark is of the
// wrong kind), before and after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note. One EXPECTED GAP is
// pinned as it is today: the attribution finding is ranked but page 1 does not print it. CR-0028 (D277): the current logic's
// standout sentence needs the sleeves with an XIRR and a BMXIRR to hold 90% of the book. This book has no transactions file, so
// its Equity sleeve (three funds, 48%) has neither and the cover is 52%: no sentence. The same book with that equity in one
// fund has a figure on every sleeve, and there the sentence on the gold ETF prints as before.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { everyFinding, findingsOf, liveText, near, repRun } from '../../../helpers/cio-representative.ts';
import { rep8, type RepCase } from '../../../fixtures/cio-representative-books.ts';
import { bookBytes } from '../../../fixtures/make-books.ts';
import { loadSheetJS } from '../../../helpers/sheetjs.ts';
import { beforeAfter, storeOf } from '../../../parity/cio-before-after.ts';
import { swotOf, type SwotBook } from '../../../../app/src/observations/swot.ts';
import { swotBookOf } from '../../../../app/src/views/swot-vm.ts';
import type { D4Figures } from '../../../../app/src/insights/tests/cio-d4.ts';
import type { E2Figures } from '../../../../app/src/insights/tests/cio-e2.ts';

/** The new dashboard's SWOT input of the family scope (no transactions file). */
function swotBook(c: RepCase): SwotBook {
  const s = storeOf(c, bookBytes(loadSheetJS(), c.book)).get();
  return swotBookOf({ review: s.review!, lookthrough: s.lookthrough, scopeKey: 'family', performance: null, irrReturns: null }, null)!;
}
const standouts = (b: SwotBook): string[] => swotOf(b).strengths.filter((x) => x.id === 'S6').map((x) => x.rb);
const STANDOUT = 'The Commodity sleeve (32.00% of the book) is the standout performer, at 21.50% XIRR versus its blended benchmark 6.60%.';

describe('book 8: a strong headline return, poor attribution, a benchmark of the wrong kind', () => {
  test('key finding: CIO-D4, the gold ETF gives Rs 4.8 Cr of the Rs 6.3 Cr gain (76.19%) from 32.00% of the book', () => {
    const { run } = repRun('rep-8');
    const [d4] = findingsOf(run, 'CIO-D4');
    assert.ok(run.selection.ranked.includes(d4!), 'ranked, material');
    const x = d4!.figures as D4Figures;
    assert.deepEqual([x.top.label, x.top.valueCr, x.top.investedCr, x.sleeve, x.linesWithGain], ['Nippon India ETF Gold BeES', 8, 3.2, 'Commodity', 5]);
    assert.ok(near(x.top.gainCr, 4.8, 1e-9) && near(x.totalGainCr, 6.3, 1e-9) && near(x.top.gainShare, 4.8 / 6.3, 1e-6));
    assert.ok(near(x.restGainCr, 1.5, 1e-9) && near(x.restInvestedCr, 15.5, 1e-9));
  });
  test('EXPECTED GAP: page 1 does not print the attribution, and the benchmark fit is unknown (the base file names no benchmark)', () => {
    const { run } = repRun('rep-8');
    const d4 = findingsOf(run, 'CIO-D4')[0]!;
    const onPage1 = [...run.page1!.attention, ...run.page1!.positives].some((i) => i.findingId === d4.id || i.children.includes(d4.id));
    assert.equal(onPage1, false, 'EXPECTED GAP: when page 1 prints the attribution, turn this into a pin of its sentence');
    assert.equal((d4.figures as D4Figures).benchmarkFit, 'unknown');
  });
  test('page 1 leads with commodities 32.00% against the Balanced 0% to 10% band: Rs 5.5 Cr above its top', () => {
    const { run, out } = repRun('rep-8');
    assert.equal(out.after.page1First, 'CIO-E2');
    const c = (findingsOf(run, 'CIO-E2')[0]!.figures as E2Figures).out.find((r) => r.key === 'commodity')!;
    assert.deepEqual([c.pct, c.maxPct, c.side, c.edgeCr], [32, 10, 'above', 5.5]);
  });
  test('forbidden: the gold ETF\'s 21.5% against a 6.6% benchmark read as a strength (no positive finding on it)', () => {
    const { run } = repRun('rep-8');
    assert.ok(!everyFinding(run).some((f) => f.severity === 'positive' && f.subjects.some((s) => /Gold BeES/i.test(s))));
    const right = run.text.page1!.sections.find((s) => s.heading === 'What is right')?.items.map((i) => i.text).join(' ') ?? '';
    assert.doesNotMatch(right, /gold|commodit/i);
  });
  test('before: the current logic names no standout sleeve: those with a figure hold 52.00% of the book, under 90% (CR-0028, D277)', () => {
    const { c, out } = repRun('rep-8');
    const b = swotBook(c);
    const { Commodity, Equity, Debt } = b.sleeves!;
    assert.deepEqual([b.totalCmv, Commodity!.cmv, Equity!.cmv, Debt!.cmv], [25, 8, 12, 5]);
    assert.deepEqual([Commodity!.xirr, Commodity!.bmXirr, Debt!.xirr, Debt!.bmXirr], [21.5, 6.6, 7.5, 7.3], 'one holding each: its own figures');
    assert.deepEqual([Equity!.xirr, Equity!.bmXirr], [null, null], 'three funds and no transactions to pool');
    assert.ok(near((Commodity!.cmv + Debt!.cmv) / b.totalCmv * 100, 52, 1e-9));
    assert.deepEqual(standouts(b), [], 'new dashboard');
    assert.doesNotMatch(liveText(out), /standout performer/, 'current dashboard');
  });
  test('before, the same book with its equity in one fund (a figure on every sleeve): the current logic calls the commodity sleeve the standout performer, 21.50% against 6.60%; the new engine still gives the gold ETF no strength', () => {
    const c = rep8();
    const [gold, large, , , bond] = c.book;
    const one: RepCase = { ...c, id: 'rep-8-one-equity-fund', book: [gold!, { ...large!, mv: 12e7, invested: 11.1e7 }, bond!] };
    const { run, ...out } = beforeAfter(one);
    assert.ok(liveText(out).split('\n').includes(STANDOUT), 'current dashboard');
    assert.deepEqual(standouts(swotBook(one)), [STANDOUT], 'new dashboard');
    assert.ok(run && !everyFinding(run).some((f) => f.severity === 'positive' && f.subjects.some((s) => /Gold BeES/i.test(s))));
  });
});
