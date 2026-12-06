// covers: E-121 U-60 U-61
// C-07 Review snapshot, Review Only (A35, plan M5). Known answers by hand on a synthetic run (obs-sample.ts) and the
// synthetic overview view-model (sample-vm.ts): 5 positives give 4 "working" cards (the composition's first four); 7
// observations needing attention, overlap with no fired rule and fund quality fired only as "watch" give 6 rows: the first
// four attention rows, the overlap status row and the fund-quality card, and "3 further" counted on the slide; a stale edit
// prints the generated parts with its note; the facts strip prints the overview's own figures and dashes with reasons.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C07_NO_VERDICT, C07_NOT_COMPUTED, c07Facts, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { SET_ASIDE_STALE } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { lintText, type TextRun } from '../../../app/src/exports/pptx/text-lint.ts';
import { standardVM } from './sample-vm.ts';
import { composition, editOf, vmOf, type Spec } from './obs-sample.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const onSlide = (s: { shapes: { name: string; text: string }[] }): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ');

/** §2.5: every text passes the lint; the dash alone is allowed in a KPI tile's value (context 'tile'). */
function assertLint(s: { index: number; notes: string; shapes: { name: string; text: string; hasText: boolean }[] }): void {
  const runs: TextRun[] = [...s.shapes.filter((o) => o.hasText).map((o): TextRun => ({ text: o.text, context: / value$/.test(o.name) ? 'tile' : 'text' })), { text: s.notes, context: 'text' }];
  assert.deepEqual(lintText(runs), [], `slide ${s.index}`);
}

function run() {
  const specs: Spec[] = [
    ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `POS-0${k + 1}`, severity: 'positive' })),
    { ruleId: 'CON-01' }, { ruleId: 'CON-02' },
    ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `ALL-0${k + 1}` })),
    { ruleId: 'PERF-06', severity: 'watch', driver: 'return' },
  ];
  const c = composition(specs, { notFired: [{ kind: 'not-evaluated', ruleId: 'DIV-03', reason: 'not evaluated: no overlap data', missing: [] }] as never });
  return { c, vm: vmOf(c, [editOf(c, 5, 'A concentration edit made on figures since changed.', true)]) };
}

describe('C-07 Review snapshot (Review Only)', () => {
  test('4 working cards, 6 attention rows covering the three families, 3 further counted, the stale edit set aside', async () => {
    const { c, vm } = run();
    const overview = standardVM();
    const facts = c07Facts(overview, null, true);
    const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts }, opts));
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    const keyOf = (k: number) => vm.groups.flatMap((g) => g.items).find((x) => x.id === c.shown[k]!.observation.id)!.key;
    assert.deepEqual(result.working, [0, 1, 2, 3].map(keyOf));
    assert.deepEqual(result.attention, [keyOf(5), keyOf(6), keyOf(7), keyOf(8), 'status:overlap', keyOf(12)]);
    assert.deepEqual(result.covered, ['concentration', 'overlap', 'fund-quality']);
    const on = onSlide(s);
    assert.ok(on.startsWith('Family. Portfolio as on 30 Sep 2026.'), on);
    assert.ok(on.includes('3 further observations needing attention are not on this slide'), on);
    assert.ok(on.includes(`${SET_ASIDE_STALE} (CON-01)`), on);
    const rows = s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
    assert.equal(rows.length, 6);
    assert.ok(rows[0]!.startsWith('Diagnosis: ') && rows[0]!.includes(c.shown[5]!.text!.full), rows[0]);
    assert.ok(!rows.join(' ').includes('since changed'), 'the stale edit is not printed');
    assert.ok(rows[4]!.startsWith('Overlap: no rule of this family fired on the data supplied') && rows[4]!.includes('Not evaluated: DIV-03.'), rows[4]);
    assert.equal(s.shapes.find((o) => o.name === 'C-07 verdict text')!.text, `OUR VIEW  ${C07_NO_VERDICT}`);
    // Facts: F1 to F3 the overview's own displays; F6 and the rest a dash with the reason on the slide.
    const kpi = (id: string) => overview.kpis.find((k) => k.id === id)!.figure.display;
    assert.equal(result.facts[0]!.text, kpi('cmv').text + (kpi('cmv').marker ?? ''));
    assert.equal(result.facts[2]!.text, kpi('gain').text + (kpi('gain').marker ?? ''));
    assert.equal(s.shapes.find((o) => o.name === 'C-07 F1 label')!.text, overview.kpis.find((k) => k.id === 'cmv')!.label);
    assert.ok(on.includes(`A dash marks a fact ${C07_NOT_COMPUTED}: Asset allocation, Market-cap exposure, Performance against benchmark, Risk-adjusted metrics, Concentration, Overlap, Fund quality.`), on);
    assert.ok(on.includes('A dash marks a fact left blank: this scope has no equity looked through: Sector exposure.'), on);
    assertContentArea(s);
    assertLint(s);
    assert.ok(s.xml.includes(MARKER));
  });

  test('a family covered only by the sixth attention row keeps it when the other two families need rows of their own', async () => {
    const c = composition([...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `ALL-0${k + 1}` })), { ruleId: 'CON-01' }]);
    const vm = vmOf(c);
    const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: c07Facts(standardVM(), null, true) }, opts));
    const keyOf = (k: number) => vm.groups.flatMap((g) => g.items).find((x) => x.id === c.shown[k]!.observation.id)!.key;
    assert.deepEqual(result.attention, [keyOf(0), keyOf(1), keyOf(2), 'status:overlap', 'status:fund-quality', keyOf(5)]);
    assert.deepEqual(result.covered, ['concentration', 'overlap', 'fund-quality']);
    assert.ok(onSlide(inv.slides[0]!).includes('2 further observations needing attention are not on this slide'));
  });

  test('a client scope: the overview facts are dashes with their reason; the RB composition is refused', async () => {
    const { c, vm } = run();
    const facts = c07Facts(standardVM(), null, false);
    assert.ok(facts.facts.slice(0, 3).every((f) => f.figure === null && /family's/.test(f.why!)));
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts }, opts));
    assert.ok(onSlide(inv.slides[0]!).includes('the overview figures are the family\'s'));
    assert.throws(() => renderC07({} as never, { vm, composition: { ...c, mode: 'RB' }, facts }, opts), /With Rebalancing variant is not built/);
  });
});
