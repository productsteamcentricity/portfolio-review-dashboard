// covers: E-44 E-45 U-22 BR-8.3 BR-8.5 representative test portfolios 1 to 8 (the owner's sections 20 and 21)
// The eight books of tests/fixtures/cio-representative-books.ts together: the new engine must not force the same
// observations onto different portfolios (no two books give the same page 1 or the same overall view or the same first
// item), the before-and-after is deterministic, and the printed pages keep the language rules. One known defect of the
// printed text was a todo here until ticket W223: a template's conditional part printed raw on book 8.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { REP_CASES } from '../../../fixtures/cio-representative-books.ts';
import { beforeAfter } from '../../../parity/cio-before-after.ts';
import { repRun } from '../../../helpers/cio-representative.ts';

const IDS = REP_CASES.map((mk) => mk().id);
const runs = () => IDS.map((id) => repRun(id));
const overall = (r: ReturnType<typeof repRun>): string => r.run.text.page1!.sections.find((s) => s.heading === 'Overall view')!.items.map((i) => i.text).join(' ');
const firstItem = (r: ReturnType<typeof repRun>): string => r.run.text.page1!.sections.find((s) => s.heading === 'Needs attention')!.items[0]!.text;
const pageText = (r: ReturnType<typeof repRun>): string => [r.out.after.page1 ?? '', r.out.after.page2 ?? ''].join('\n');

describe('the eight books: different portfolios, different observations', () => {
  test('every book draws page 1 with an overall view and an item that needs attention; page 2 unless two equity funds or fewer', () => {
    for (const r of runs()) {
      assert.equal(r.out.after.why, null, r.c.id);
      assert.ok(r.out.after.page1, r.c.id);
      assert.equal(r.out.after.page2 === null, r.run.page2!.mode === 'note', `${r.c.id}: page 2 is a note only below the page's equity-fund count`);
      assert.ok(overall(r).length > 0 && firstItem(r).length > 0, r.c.id);
    }
  });
  test('no two books give the same page 1, the same overall view or the same first item', () => {
    const rs = runs();
    for (const [what, of] of [['page 1', (r: ReturnType<typeof repRun>) => r.out.after.page1!], ['overall view', overall], ['first item', firstItem]] as const) {
      const seen = new Map<string, string>();
      for (const r of rs) {
        const t = of(r);
        assert.ok(!seen.has(t), `${what}: ${r.c.id} repeats ${seen.get(t)}: ${t.slice(0, 200)}`);
        seen.set(t, r.c.id);
      }
    }
  });
  test('the books do not share one lead: at least five different tests lead page 1 or the ranking across the eight', () => {
    const rs = runs();
    const leads = new Set(rs.map((r) => r.out.after.page1First));
    assert.ok(leads.size >= 4, [...leads].join(' '));
    assert.ok(new Set([...rs.map((r) => r.out.after.page1First), ...rs.map((r) => r.out.after.ranked[0]!.testId)]).size >= 5);
  });
  test('the before and after of a book is deterministic: the same book twice gives the same output', () => {
    const c = REP_CASES[6]!();
    const a = beforeAfter(c); const b = beforeAfter(c);
    const strip = (x: ReturnType<typeof beforeAfter>) => { const { run: _r, ...o } = x; return JSON.stringify(o); };
    assert.equal(strip(a), strip(b));
  });
  test('the printed pages carry no long dash and no "pp" (BR-8.5; the owner\'s rules 1 to 3)', () => {
    for (const r of runs()) {
      assert.doesNotMatch(pageText(r), /[\u2013\u2014]/, r.c.id);
      assert.doesNotMatch(pageText(r), /\d\s?pp\b/, r.c.id);
    }
  });
  test('no template text is printed raw ("[?" of a conditional part; book 8 printed one before ticket W223)', () => {
    for (const r of runs()) assert.doesNotMatch(pageText(r), /\[\?/, r.c.id);
  });
});
