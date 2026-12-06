// covers: E-121 U-59
// C-14 SWOT (A35, plan M5). Known answers by hand on a synthetic run (obs-sample.ts): five observations with a W pointer give
// four on the slide (the composition's top four, in its order) and "1 further pointer" counted on the slide; an empty
// quadrant prints "None identified on the data supplied" and its status (the rules feeding it: fired with no pointer, did
// not fire, not evaluated, not tested) stays on the slide; one slide, marked, linted, in the content area.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C14_EMPTY, C14_STATUS_NOTE, c14Included, emptyBoxText, emptyStatus, renderC14, type C14Input } from '../../../app/src/exports/pptx/components/C-14-swot.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';
import { composition, vmOf } from './obs-sample.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const onSlide = (s: { shapes: { name: string; text: string }[] }): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-14 notes').map((o) => o.text).join(' ');

function input(): C14Input {
  const c = composition([
    ...Array.from({ length: 5 }, (_x, k) => ({ ruleId: `CON-0${k + 1}`, subject: `h${k}`, pointers: { W: `Made up weakness pointer ${k + 1} of the synthetic book.` } })),
    { ruleId: 'DIV-03', swot: ['T'] },
  ]);
  const vm = { ...vmOf(c), notFired: [
    { ruleId: 'PERF-06', outcome: 'silent' as const, reason: 'silent: trigger not met', line: '', missing: [] },
    { ruleId: 'DIV-08', outcome: 'not evaluated' as const, reason: 'not evaluated: x', line: '', missing: [] },
  ], notTested: [{ ruleId: 'CON-09', line: '' }] };
  const rules = [
    { id: 'CON-01', swot: ['W', 'T'] }, { id: 'DIV-03', swot: ['W', 'T'] }, { id: 'PERF-06', swot: ['T'] }, { id: 'DIV-08', swot: ['T'] },
    { id: 'CON-09', swot: ['T'] }, { id: 'POS-01', swot: ['S'] },
  ] as C14Input['rules'];
  return { composition: c, vm, rules };
}

describe('C-14 SWOT', () => {
  test('W with 5 pointers prints the top 4 and counts the fifth; empty quadrants say so with their status on the slide', async () => {
    const inp = input();
    assert.ok(c14Included(inp.composition));
    const { inv, result } = await deckOf((pptx) => renderC14(pptx, inp, opts));
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    assert.deepEqual(result.printed.W, inp.composition.swot.W.pointers.map((p) => p.text));
    assert.equal(result.printed.W.length, 4);
    assert.ok(result.printed.W[0]!.includes('pointer 1') && result.printed.W[3]!.includes('pointer 4'));
    const w = s.shapes.find((o) => o.name === 'C-14 W pointers')!.text;
    assert.ok(!w.includes('pointer 5'));
    for (const q of ['S', 'O']) assert.equal(s.shapes.find((o) => o.name === `C-14 ${q} pointers`)!.text, C14_EMPTY, q);
    // W-66b B4: DIV-03 fired and feeds T with no pointer: T does not read "None identified".
    assert.equal(s.shapes.find((o) => o.name === 'C-14 T pointers')!.text, '1 fired observation belongs here (DIV-03); its SWOT wording is not written yet (default awaiting the owner). It is listed in section 3 of the screen.');
    const on = onSlide(s);
    assert.ok(on.startsWith('Family. Portfolio as on 30 Sep 2026.'), on);
    assert.ok(on.includes('Weaknesses: 1 further pointer is not on the slide (four a quadrant, by materiality).'), on);
    // T: DIV-03 fired with no T pointer; PERF-06 did not fire; DIV-08 not evaluated; CON-09 not tested. CON-01's
    // observations feed W only (the observation's own quadrants, a finding may narrow its rule's), so they are not counted for T.
    const t = emptyStatus('T', inp);
    assert.equal(t, 'Threats, the rules that feed it and did not fire: did not fire: PERF-06; not evaluated: DIV-08; not tested on this scope: CON-09.');
    assert.ok(on.includes(t), on);
    assert.ok(on.includes(emptyStatus('S', inp)) && on.includes(C14_STATUS_NOTE));
    assert.ok(on.includes(emptyStatus('O', inp)));
    assert.equal(emptyStatus('O', inp), 'Opportunities: no rule of this build feeds this quadrant.');
    assertContentArea(s);
    assertLint(s);
    assert.ok(s.xml.includes(MARKER));
  });

  test('an all-empty SWOT is not included and the renderer refuses it', () => {
    const c = composition([{ ruleId: 'CON-01', swot: ['W', 'T'] }]);
    assert.equal(c14Included(c), false);
    assert.throws(() => renderC14({} as never, { composition: c, vm: vmOf(c), rules: [] }, opts), /no quadrant has a pointer/);
  });

  test('W-66b B4: the CON-04 case through composeRun: Weaknesses never reads "None identified"; it names CON-04 and points to C-13', async () => {
    const { composeRun } = await import('../../../app/src/observations/compose.ts');
    const { RULES } = await import('../../../app/src/observations/rules/index.ts');
    const obs = (k: number) => ({
      id: `CON-04@1:family:fp1_${String(k).padStart(16, '0')}`, ruleId: 'CON-04', ruleVersion: 1, family: 'concentration', mode: 'RO', section: 'concentration',
      severity: 'attention', driver: 'risk', swot: ['W', 'T'], subject: `stock${k}`, affectedShare: 0.5 - k / 100, evidence: [],
      fingerprint: `fp1_${String(k).padStart(16, '0')}`, thresholds: { version: 1, values: {} }, dataQuality: { status: 'OK', notes: [] },
      fills: { top_n: '10', top10_pct: `${60 + k}.00%`, coverage_clause: '', stock: `Made Up Co ${k}`, stock_pct: `${12 + k}.50%` },
    });
    const c = composeRun({ scopeKey: 'family', mode: 'RO', asOf: '2026-09-30', results: [{ kind: 'fired', ruleId: 'CON-04', observations: [0, 1, 2, 3, 4].map(obs) }] } as never, RULES);
    const vm = vmOf(c);
    assert.ok(c.swot.T.pointers.length > 0 && c.swot.W.pointers.length === 0, JSON.stringify(c.swot));
    const narrativeIds = new Set(vm.groups.flatMap((g) => g.items.map((x) => x.id)));
    const { inv } = await deckOf((pptx) => renderC14(pptx, { composition: c, vm, rules: RULES, narrativeIds }, opts));
    const w = inv.slides[0]!.shapes.find((o) => o.name === 'C-14 W pointers')!.text;
    assert.equal(w, '5 fired observations belong here (CON-04); their SWOT wording is not written yet (default awaiting the owner). They are on the Observations slide.');
    assert.notEqual(emptyBoxText('S', { composition: c, vm, rules: RULES }), w);
    // W-66c N2: without C-13 in the deck, the box says where they are without pointing to an absent slide.
    assert.equal(emptyBoxText('W', { composition: c, vm, rules: RULES, narrativeIds, observationsInDeck: false }), '5 fired observations belong here (CON-04); their SWOT wording is not written yet (default awaiting the owner). They are in section 3 of the review, not in this deck.');
    assert.equal(emptyBoxText('S', { composition: c, vm, rules: RULES }), C14_EMPTY);
  });

  test('W-66b C-F2: an outcome is printed under its own name ("not applicable", "error", an unknown one), never as "not evaluated"', () => {
    const inp = input();
    const stub = (outcome: string, ruleId: string) => ({ ruleId, outcome: outcome as never, reason: 'x', line: '', missing: [] });
    const vm = { ...inp.vm, notFired: [stub('not applicable', 'PERF-06'), stub('error', 'DIV-08'), stub('a future outcome', 'CON-09')], notTested: [] };
    const t = emptyStatus('T', { ...inp, vm });
    assert.equal(t, 'Threats, the rules that feed it and did not fire: not applicable: PERF-06; error: DIV-08; a future outcome: CON-09.');
    assert.ok(!t.includes('not evaluated'));
  });
});
