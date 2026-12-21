// covers: E-44 E-45 U-22 BR-8.3 CIO-D4 CIO-E2 CIO-H2C representative test portfolio 8 (the owner's section 20)
// Book 8 of tests/fixtures/cio-representative-books.ts (Rs 25 Cr: a gold ETF carries the gain and its benchmark is of the
// wrong kind), before and after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note. One EXPECTED GAP is
// pinned as it is today: the attribution finding is ranked but page 1 does not print it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { everyFinding, findingsOf, liveText, near, repRun } from '../../../helpers/cio-representative.ts';
import type { D4Figures } from '../../../../app/src/insights/tests/cio-d4.ts';
import type { E2Figures } from '../../../../app/src/insights/tests/cio-e2.ts';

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
  test('before: the current logic calls the commodity sleeve the standout performer, 21.50% against 6.60%', () => {
    const { out } = repRun('rep-8');
    assert.match(liveText(out), /The Commodity sleeve \(32\.00% of the book\) is the standout performer, at 21\.50% XIRR versus its blended benchmark 6\.60%/);
  });
});
