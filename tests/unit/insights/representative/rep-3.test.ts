// covers: E-44 E-45 U-22 BR-8.3 CIO-C2 CIO-B4 representative test portfolio 3 (the owner's section 20)
// Book 3 of tests/fixtures/cio-representative-books.ts (Rs 45 Cr: 15 shares, four PMS, two funds, a bond fund), before and
// after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, liveText, near, page1Attention, page1Positives, repRun } from '../../../helpers/cio-representative.ts';
import type { C2Figures } from '../../../../app/src/insights/tests/cio-c2.ts';
import type { B4HouseFigures } from '../../../../app/src/insights/tests/cio-b4.ts';

describe('book 3: high direct equity and several PMS', () => {
  test('key finding: CIO-C2, all Rs 18 Cr of the 15 shares are companies the funds already hold, on page 1', () => {
    const { run } = repRun('rep-3');
    const [c2] = findingsOf(run, 'CIO-C2');
    const x = c2!.figures as C2Figures;
    assert.deepEqual([x.directLines, x.directCr, x.overlappedCr, x.shareOfDirect, x.overlappedCompanies], [15, 18, 18, 1, 15]);
    assert.equal(x.largest!.label, 'ICICI Bank Ltd.');
    assert.equal(x.largest!.directCr, 2);
    assert.ok(near(c2!.affectedShare, 18 / 45, 1e-9), '40.00% of the book');
    assert.ok(page1Attention(run).includes('CIO-C2'));
  });
  test('page 1 leads with the HSBC house: the bond fund is Rs 6 Cr of Rs 13 Cr of mutual funds (46.15%)', () => {
    const { run, out } = repRun('rep-3');
    assert.equal(out.after.page1First, 'CIO-B4');
    const h = findingsOf(run, 'CIO-B4')[0]!.figures as B4HouseFigures;
    assert.deepEqual([h.house, h.cr, h.mfBookCr], ['HSBC', 6, 13]);
    assert.ok(near(h.pctOfMfBook, (6 / 13) * 100, 0.01));
  });
  test('forbidden: a "distinct direct book" positive (CIO-C2 positive) when every share repeats the funds', () => {
    const { run } = repRun('rep-3');
    assert.ok(findingsOf(run, 'CIO-C2').every((f) => f.severity !== 'positive'));
    assert.ok(!page1Positives(run).includes('CIO-C2'));
  });
  test('before: the current logic gives the product split and does not say the shares repeat the funds', () => {
    const { out } = repRun('rep-3');
    const live = liveText(out);
    assert.match(live, /40\.00% Direct Equity, 31\.11% PMS, 28\.89% Mutual Funds/);
    assert.doesNotMatch(live, /held (directly|twice)|repeat|already (own|hold)/i);
  });
});
