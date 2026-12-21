// covers: E-44 E-45 U-22 BR-8.3 CIO-B4 CIO-H2C CIO-H1 representative test portfolio 6 (the owner's section 20)
// Book 6 of tests/fixtures/cio-representative-books.ts (Rs 15 Cr of Indian equity and credit funds; no gold, nothing
// overseas), before and after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { everyFinding, findingsOf, liveText, near, repRun } from '../../../helpers/cio-representative.ts';
import type { B4HouseFigures } from '../../../../app/src/insights/tests/cio-b4.ts';
import type { H2CFigures } from '../../../../app/src/insights/tests/cio-h2c.ts';

describe('book 6: no gold and no international exposure', () => {
  test('page 1 leads with the HDFC house (Rs 6.5 Cr, 43.33% of Rs 15 Cr); the engine ranks the cost first, H1 merged into it', () => {
    const { run, out } = repRun('rep-6');
    assert.equal(out.after.page1First, 'CIO-B4');
    const h = findingsOf(run, 'CIO-B4')[0]!.figures as B4HouseFigures;
    assert.deepEqual([h.house, h.cr, h.mfBookCr], ['HDFC', 6.5, 15]);
    assert.ok(near(h.pctOfMfBook, (6.5 / 15) * 100, 0.01));
    const top = run.selection.ranked[0]!;
    assert.deepEqual([top.testId, [...new Set(top.children!.map((c) => c.testId))].sort()], ['CIO-H2C', ['CIO-H1', 'CIO-H2C']]);
    const c = top.children!.find((x) => x.testId === 'CIO-H2C')!.figures as H2CFigures;
    assert.equal(c.ceilingBp, 90);
    assert.ok(near(c.rupeesOverPerYear, (c.overBp / 10000) * 15e7, 1), 'the rupees above the ceiling are the basis points on Rs 15 Cr');
  });
  test('forbidden: "add gold" or any overseas or gold suggestion; no allocation-gap test fires without a strategic allocation', () => {
    const { run } = repRun('rep-6');
    const text = [run.text.page1!, run.text.page2].flatMap((p) => p?.sections ?? []).flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.doesNotMatch(text, /gold|overseas|international|global|commodit/i);
    assert.ok(!everyFinding(run).some((f) => ['CIO-B6', 'CIO-I1'].includes(f.testId as string)));
  });
  test('before: the current logic tells this book to add gold, international equity, PMS and AIF', () => {
    const { out } = repRun('rep-6');
    const live = liveText(out);
    assert.match(live, /limited or no exposure to: Gold \/ Commodities/);
    assert.match(live, /Selectively adding these would broaden diversification/);
  });
});
