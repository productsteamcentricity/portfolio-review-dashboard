// covers: E-44 E-45 U-22 BR-8.3 CIO-B3 CIO-C2 CIO-B1 CIO-B5 representative test portfolio 7 (the owner's section 20)
// Book 7 of tests/fixtures/cio-representative-books.ts (Rs 8 Cr in five products, all banks), before and after
// (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, liveText, page1Positives, repRun } from '../../../helpers/cio-representative.ts';
import type { B1Figures } from '../../../../app/src/insights/tests/cio-b1.ts';
import type { B3Figures } from '../../../../app/src/insights/tests/cio-b3.ts';

describe('book 7: few products, concentrated underlying exposure', () => {
  test('key finding: CIO-B3, Bank against the 35% sector limit, ranked first and page 1 first', () => {
    const { run, out } = repRun('rep-7');
    assert.equal(out.after.ranked[0]!.testId, 'CIO-B3');
    assert.equal(out.after.page1First, 'CIO-B3');
    const x = run.selection.ranked[0]!.figures as B3Figures;
    assert.deepEqual([x.sector, x.limitPct, x.equityExposureCr, x.coverage], ['Bank', 35, 8, 1]);
    assert.ok(x.totalCr >= 3.5 && x.totalCr <= 8, `at least the two shares and the bank ETF, Rs 3.5 Cr: ${x.totalCr}`);
    assert.ok(Math.abs(x.pctOfEquity - (x.totalCr / 8) * 100) < 1e-6);
  });
  test('HDFC Bank behind four lines: Rs 1.2 Cr directly and the rest through the funds and the ETF (C2 with B1)', () => {
    const { run } = repRun('rep-7');
    const c2 = run.selection.ranked.find((f) => f.testId === 'CIO-C2')!;
    const b1 = c2.children!.find((c) => c.testId === 'CIO-B1')!.figures as B1Figures;
    assert.deepEqual([b1.company.label, b1.directCr, b1.lines], ['HDFC Bank Ltd.', 1.2, 4]);
  });
  test('forbidden: "no line dominates" (B5 positive) or a sub-scale finding (A4) on five lines of Rs 0.8 Cr to Rs 2.5 Cr', () => {
    const { run } = repRun('rep-7');
    assert.ok(!page1Positives(run).includes('CIO-B5'));
    assert.ok(findingsOf(run, 'CIO-B5').every((f) => f.severity !== 'positive'));
    assert.equal(findingsOf(run, 'CIO-A4').length, 0);
  });
  test('before: the current logic also sees the sector (Bank 75.57% of equity)', () => {
    const { out } = repRun('rep-7');
    assert.match(liveText(out), /Concentrated exposure to Bank \(75\.57% of equity\)/);
  });
});
