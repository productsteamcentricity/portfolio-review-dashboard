// covers: E-44 E-45 U-22 BR-8.3 CIO-F1 CIO-B1 representative test portfolio 5 (the owner's section 20)
// Book 5 of tests/fixtures/cio-representative-books.ts (Rs 50 Cr, debt Rs 36 Cr, one issuer's NCDs Rs 20 Cr), before and
// after (tests/parity/cio-before-after.ts). Hand arithmetic: the fixture's note.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findingsOf, liveText, repRun } from '../../../helpers/cio-representative.ts';
import type { F1Figures } from '../../../../app/src/insights/tests/cio-f1.ts';

describe('book 5: a large debt allocation with poor credit diversification', () => {
  test('key finding: CIO-F1 on Bajaj Finance, Rs 20 Cr of NCDs in Rs 36 Cr of debt against a 15% limit, page 1 first', () => {
    const { run, out } = repRun('rep-5');
    assert.equal(out.after.page1First, 'CIO-F1');
    const f = findingsOf(run, 'CIO-F1').find((x) => x.severity !== 'positive')!;
    const x = f.figures as F1Figures;
    assert.deepEqual([x.issuer.label, x.directCr, x.debtCr, x.limitPct], ['Bajaj Finance Ltd.', 20, 36, 15]);
    assert.ok(x.pctOfDebt >= (20 / 36) * 100 && x.pctOfDebt < 60, `55.56% before the funds' paper: ${x.pctOfDebt}`);
    const text = run.text.page1!.sections.find((s) => s.heading === 'Needs attention')!.items[0]!.text;
    assert.match(text, /Bajaj Finance NCD 2028 is also 16\.0% of the portfolio/);
  });
  test('forbidden: an F1 positive ("no issuer passes the limit"), the sovereign counted as an issuer, or the credit called well contained', () => {
    const { run } = repRun('rep-5');
    assert.ok(findingsOf(run, 'CIO-F1').every((f) => f.severity !== 'positive'));
    assert.ok(findingsOf(run, 'CIO-F1').every((f) => !/government|india|sovereign/i.test((f.figures as F1Figures).issuer?.label ?? '')));
    assert.doesNotMatch(run.text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join(' '), /well contained|no issuer passes/i);
  });
  test('before: the current logic calls the credit well contained and names no issuer', () => {
    const { out } = repRun('rep-5');
    const live = liveText(out);
    assert.match(live, /68\.56% in sovereign \/ AAA-equivalent paper, keeping credit and interest-rate risk well contained/);
    assert.doesNotMatch(live, /Bajaj|issuer/i);
    assert.ok(!out.before.next.cards.some((c) => /Bajaj|issuer/i.test(c.text)));
  });
});
