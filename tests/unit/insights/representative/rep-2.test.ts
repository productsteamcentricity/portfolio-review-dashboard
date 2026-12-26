// covers: E-44 E-45 U-22 BR-8.3 CIO-H2C CIO-A2 CIO-E2 representative test portfolio 2 (the owner's section 20)
// Book 2 of tests/fixtures/cio-representative-books.ts (Rs 110 Cr: funds, PMS and AIF), before and after
// (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, liveText, near, page1Attention, repRun } from '../../../helpers/cio-representative.ts';
import type { A2Figures } from '../../../../app/src/insights/tests/cio-a2.ts';
import type { E2Figures } from '../../../../app/src/insights/tests/cio-e2.ts';
import type { H2CFigures } from '../../../../app/src/insights/tests/cio-h2c.ts';

describe('book 2: mutual funds, PMS and AIF', () => {
  test('key finding: CIO-H2C, the cost above the ceiling of the former Moderately Aggressive bands (Balanced adjusted by the analyst, W-241), with the PMS and AIF part named as assumed', () => {
    const { run, out } = repRun('rep-2');
    assert.equal(out.after.ranked[0]!.testId, 'CIO-H2C');
    const top = run.selection.ranked[0]!;
    assert.equal(top.evidenceClass, 'moderate', 'an assumed fee is never high confidence');
    const h = top.figures as H2CFigures;
    assert.deepEqual([h.profile, h.ceilingBp, h.ips!.bookCr, h.ips!.assumedCr], ['Balanced (adjusted by the analyst)', 90, 110, 33]);
    assert.ok(near(h.ips!.assumedBp, ((24 * 250 + 9 * 150) / 79), 1e-6), `AIF Rs 24 Cr at 250 bp and PMS Rs 9 Cr at 150 bp over the Rs 79 Cr with a ratio (CR-0036; Rs 31 Cr of PMS is left out): ${h.ips!.assumedBp}`);
    assert.deepEqual(h.ips!.notCounted, [{ group: 'PMS', cr: 31 }], 'PMS 12 + 10 + 9');
    const cost = run.text.page1!.sections.filter((s) => s.heading === 'Needs attention').flatMap((s) => s.items).find((i) => i.findingIds.includes(top.id))!.text;
    assert.match(cost, /gives 93 basis points, not disclosed/);
    assert.match(cost, /Rs 31\.00 Cr of PMS is not included/);
  });
  test('page 1 leads with equity above its band (Rs 12 Cr over 80% of Rs 110 Cr) and carries the four-fund overlap group (Rs 21 Cr)', () => {
    const { run, out } = repRun('rep-2');
    assert.equal(out.after.page1First, 'CIO-E2');
    const e = findingsOf(run, 'CIO-E2')[0]!.figures as E2Figures;
    const eq = e.out.find((r) => r.key === 'effEq')!;
    assert.deepEqual([eq.side, eq.edgeCr, eq.maxPct], ['above', 12, 80]);
    const a2 = findingsOf(run, 'CIO-A2')[0]!.figures as A2Figures;
    assert.deepEqual([a2.funds, a2.clusterCr], [4, 21]);
    assert.ok(page1Attention(run).includes('CIO-A2'));
  });
  test('forbidden: a PMS or AIF fee presented as disclosed (no finding prices them as disclosed; H2 is to confirm)', () => {
    const { run } = repRun('rep-2');
    const h = run.selection.ranked[0]!.figures as H2CFigures;
    assert.deepEqual(h.ips!.disclosedGroups, ['mutual funds']);
    assert.ok(findingsOf(run, 'CIO-H2').every((f) => f.evidenceClass === 'data-limited'));
  });
  test('before: the current logic states the product split and no cost of the book', () => {
    const { out } = repRun('rep-2');
    const live = liveText(out);
    assert.match(live, /41\.82% Mutual Funds, 36\.36% PMS, 21\.82% AIF/);
    assert.doesNotMatch(live, /basis points|cost of the (book|portfolio)|expense ratio/i);
  });
});
