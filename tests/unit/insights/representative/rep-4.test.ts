// covers: E-44 E-45 U-22 BR-8.3 CIO-B1 CIO-F1 CIO-C2 representative test portfolio 4 (the owner's section 20)
// Book 4 of tests/fixtures/cio-representative-books.ts (Rs 35 Cr: one company as shares, bonds and through funds; no group
// map), before and after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { everyFinding, findingsOf, liveText, near, repRun } from '../../../helpers/cio-representative.ts';
import type { B1Figures } from '../../../../app/src/insights/tests/cio-b1.ts';

describe('book 4: one corporate group across equity and debt', () => {
  test('key finding: CIO-B1 merged with F1 and C2 on Bajaj Finance: Rs 5 Cr of shares and Rs 7 Cr of NCDs, page 1 first', () => {
    const { run, out } = repRun('rep-4');
    assert.equal(out.after.page1First, 'CIO-B1');
    const top = run.selection.ranked.find((f) => f.testId === 'CIO-B1' && f.children)!;
    assert.deepEqual([...new Set(top.children!.map((c) => c.testId))].sort(), ['CIO-B1', 'CIO-C2', 'CIO-F1']);
    const x = top.children!.find((c) => c.testId === 'CIO-B1')!.figures as B1Figures;
    assert.equal(x.company.label, 'Bajaj Finance Ltd.');
    assert.equal(x.directCr, 5);
    assert.ok(x.viaDebtCr >= 7 && x.viaDebtCr < 7.5, `the two NCDs (4 + 3) and the debt funds' paper: ${x.viaDebtCr}`);
    assert.ok(x.totalCr >= 12 && near(x.shareOfBook, x.totalCr / 35, 1e-6), `at least 5 + 7 = Rs 12 Cr, 34.29%: ${x.totalCr}`);
    assert.equal(x.aboveLimit, true);
  });
  test('forbidden: a group finding (CIO-B2) or Bajaj Finserv folded into Bajaj Finance: no group map is on file', () => {
    const { run } = repRun('rep-4');
    assert.ok(!everyFinding(run).some((f) => (f.testId as string) === 'CIO-B2'));
    const finserv = findingsOf(run, 'CIO-B1').map((f) => f.figures as B1Figures).find((f) => f.company?.label === 'Bajaj Finserv Ltd.');
    assert.ok(finserv, 'Bajaj Finserv is its own company');
    assert.equal(finserv!.directCr, 2);
  });
  test('before: the current logic names Bajaj Finance as 25.09% of equity, without its NCDs, and calls the credit well contained', () => {
    const { out } = repRun('rep-4');
    const live = liveText(out);
    assert.match(live, /Bajaj Finance Ltd\., 25\.09% of the equity sleeve/);
    for (const s of live.split('\n').filter((x) => x.includes('Bajaj Finance'))) assert.doesNotMatch(s, /NCD|debt|issuer/i, s);
    assert.match(live, /keeping credit and interest-rate risk well contained/);
  });
});
