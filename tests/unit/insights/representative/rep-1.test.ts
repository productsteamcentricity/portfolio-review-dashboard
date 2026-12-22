// covers: E-44 E-45 U-22 BR-8.3 CIO-A1 CIO-B4 CIO-H2C CIO-A4 representative test portfolio 1 (the owner's section 20)
// Book 1 of tests/fixtures/cio-representative-books.ts (Rs 66 Cr in 22 equity funds), before and after
// (tests/parity/cio-before-after.ts): the key finding with its hand-worked figures, page 1's lead, one forbidden finding,
// and what the current logic says about the same book. Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, liveText, near, page1Attention, repRun } from '../../../helpers/cio-representative.ts';
import type { A1Figures } from '../../../../app/src/insights/tests/cio-a1.ts';
import type { B4HouseFigures } from '../../../../app/src/insights/tests/cio-b4.ts';
import type { H2CFigures } from '../../../../app/src/insights/tests/cio-h2c.ts';

describe('book 1: many mutual funds, heavy underlying overlap', () => {
  test('key finding: CIO-A1, 22 equity funds and Rs 66 Cr doing the same job, on page 1 with A2, A3 and H1 merged', () => {
    const { run } = repRun('rep-1');
    const a1 = findingsOf(run, 'CIO-A1').find((f) => f.children)!;
    assert.ok(a1, 'the merged same-job finding');
    assert.deepEqual([...new Set(a1.children!.map((c) => c.testId))].sort(), ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-H1']);
    const x = a1.children!.find((c) => c.testId === 'CIO-A1')!.figures as A1Figures;
    assert.deepEqual([x.equityFunds, x.fundsWithList, x.equityFundsCr, x.equityFundShareOfBook], [22, 22, 66, 1]);
    assert.ok(x.positions > 3 * x.distinctCompanies, `${x.positions} positions over ${x.distinctCompanies} companies`);
    assert.ok(page1Attention(run).includes('CIO-A1'));
    assert.match(run.text.page1!.sections.find((s) => s.heading === 'Needs attention')!.items.map((i) => i.text).join(' '), /six of the funds, Rs 23\.00 Cr together/);
  });
  test('the engine ranks the cost against the Growth ceiling (the former Aggressive bands, W-241) first; page 1 leads with the Axis house (Rs 19 Cr, 28.79%)', () => {
    const { run, out } = repRun('rep-1');
    assert.equal(out.after.ranked[0]!.testId, 'CIO-H2C');
    const h = run.selection.ranked[0]!.figures as H2CFigures;
    assert.deepEqual([h.profile, h.ceilingBp], ['Growth', 110]);
    assert.ok(near(h.rupeesOverPerYear, (h.overBp / 10000) * 66e7, 1), 'the rupees above the ceiling are the basis points on Rs 66 Cr');
    assert.equal(out.after.page1First, 'CIO-B4');
    // W-223 (D264 a): the two houses above the cap are one finding, Axis first
    const houses = findingsOf(run, 'CIO-B4').map((f) => f.figures as B4HouseFigures).filter((f) => f.kind === 'house');
    assert.equal(houses.length, 1);
    const [axis, hdfc] = houses[0]!.over;
    assert.deepEqual([axis!.house, axis!.cr, hdfc!.house, hdfc!.cr], ['Axis', 19, 'HDFC', 17]);
    assert.ok(near(axis!.pctOfMfBook, (19 / 66) * 100, 0.01) && near(hdfc!.pctOfMfBook, (17 / 66) * 100, 0.01));
  });
  test('forbidden: CIO-A4 sub-scale (every line is Rs 1.5 Cr or more: duplication, not fragmentation)', () => {
    const { run } = repRun('rep-1');
    assert.equal(findingsOf(run, 'CIO-A4').length, 0);
  });
  test('before: the current logic names one pair at a time and suggests PMS and AIF; it gives no book-level count', () => {
    const { out } = repRun('rep-1');
    const live = liveText(out);
    assert.match(live, /Several fund pairs show elevated overlap/);
    assert.match(live, /selective PMS and AIF strategies/);
    assert.doesNotMatch(live, /22 (equity )?funds/);
    assert.ok(out.before.next.cards.filter((c) => c.ruleId === 'DIV-03').length > 100, 'section 3 prints a card a pair');
  });
});
