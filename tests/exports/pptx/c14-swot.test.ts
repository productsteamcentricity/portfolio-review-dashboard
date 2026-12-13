// covers: E-121 U-59
// C-14 SWOT (A35, plan M5). Known answers by hand on a synthetic run (obs-sample.ts): five observations with a W pointer give
// four on the slide (the composition's top four, in its order) and "1 further pointer" counted on the slide; an empty
// quadrant prints "None identified on the data supplied" and its status (the tests feeding it: fired with no pointer, did
// not fire, could not be assessed, run on the family only) stays on the slide; one slide, marked, linted, in the content area.
// W-115a2 RE-PINS (the Moderator's decisions D102, D103, D106, D109 and D119 under the owner's delegation of 10 Dec 2026; he
// can overturn each): the status reads counts in decided words, not rule ids and engine outcomes; the box drops the rule ids
// and the mark "(default awaiting the owner)" (ticket row R10) and points to no screen section (D109); the working mark
// C14_STATUS_NOTE is not printed (R11). The counts come from the composer's own results (composition.notFired), as C-07's.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { TRIGGER_NOT_MET } from '../../../app/src/observations/rules/index.ts';
import { C14_EMPTY, C14_STATUS_NOTE, c14Included, emptyBoxText, emptyStatus, renderC14, type C14Input } from '../../../app/src/exports/pptx/components/C-14-swot.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';
import { composition, vmOf } from './obs-sample.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const onSlide = (s: { shapes: { name: string; text: string }[] }): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-14 notes').map((o) => o.text).join(' ');

function input(): C14Input {
  const c0 = composition([
    ...Array.from({ length: 5 }, (_x, k) => ({ ruleId: `CON-0${k + 1}`, subject: `h${k}`, pointers: { W: `Made up weakness pointer ${k + 1} of the synthetic book.` } })),
    { ruleId: 'DIV-03', swot: ['T'] },
  ]);
  // W-115a2: the composer's results the counts read (PERF-06 evaluated, trigger not met; DIV-08 not evaluated; CON-09 not run here)
  const c = { ...c0, notFired: [
    { kind: 'silent' as const, ruleId: 'PERF-06', ruleVersion: 1, status: 'OK' as const, reason: TRIGGER_NOT_MET },
    { kind: 'not-evaluated' as const, ruleId: 'DIV-08', ruleVersion: 1, missing: [], reason: 'x' },
    { kind: 'silent' as const, ruleId: 'CON-09', ruleVersion: 1, status: 'OK' as const, reason: TRIGGER_NOT_MET },
  ] };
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
    // W-115a2: no rule id, no mark, no section pointer (D109); fix round (D140 (1)): this call passes neither the Observations
    // slide's ids nor the Snapshot's, so where the finding is printed is not known: no where-sentence
    assert.equal(s.shapes.find((o) => o.name === 'C-14 T pointers')!.text, '1 fired observation belongs here; its SWOT wording is not written yet.');
    const on = onSlide(s);
    assert.ok(on.startsWith('Family. Portfolio as on 30 Sep 2026.'), on);
    assert.ok(on.includes('Weaknesses: 1 further pointer is not on the slide (four a quadrant, by materiality).'), on);
    // T: DIV-03 fired with no T pointer; PERF-06 did not fire; DIV-08 not evaluated; CON-09 not tested. CON-01's
    // observations feed W only (the observation's own quadrants, a finding may narrow its rule's), so they are not counted for T.
    // W-115a2 (D106, a fired finding feeds T; D119 (2) "run on the family only"): was "Threats, the rules that feed it and did
    // not fire: did not fire: PERF-06; not evaluated: DIV-08; not tested on this scope: CON-09."
    const t = emptyStatus('T', inp);
    assert.equal(t, 'Threats, the other tests behind it: 1 could not be assessed, 1 did not fire and 1 is run on the family only.');
    assert.ok(on.includes(t), on);
    assert.ok(on.includes(emptyStatus('S', inp)) && !on.includes(C14_STATUS_NOTE), 'R11: the working mark is not printed');
    assert.ok(on.includes(emptyStatus('O', inp)));
    // D103: was "Opportunities: no rule of this build feeds this quadrant."
    assert.equal(emptyStatus('O', inp), 'Opportunities: no test of this review feeds this quadrant.');
    assert.ok(!/[A-Z]{2,5}-\d{2}|awaiting the owner|section 3|this build/.test(s.shapes.map((o) => o.text).join(' ')), 'no rule id, mark, pointer or "this build" on the slide');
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
    // W-115a2 (ticket row E9, the box): was "... belong here (CON-04); their SWOT wording is not written yet (default awaiting the owner). ..."
    assert.equal(w, '5 fired observations belong here; their SWOT wording is not written yet. They are on the Observations slide.');
    assert.notEqual(emptyBoxText('S', { composition: c, vm, rules: RULES }), w);
    // W-66c N2: without C-13 in the deck, the box says where they are without pointing to an absent slide.
    // W-115a2 (D109: no section pointer): was "... They are in section 3 of the review, not in this deck."; fix round (D140 (1)):
    // the sentence only where known true: on neither slide (no Snapshot in the deck) / on the Snapshot / not known
    assert.equal(emptyBoxText('W', { composition: c, vm, rules: RULES, narrativeIds, observationsInDeck: false, snapshotIds: new Set() }), '5 fired observations belong here; their SWOT wording is not written yet. Their texts are not in this deck.');
    assert.equal(emptyBoxText('W', { composition: c, vm, rules: RULES, narrativeIds, observationsInDeck: false, snapshotIds: new Set(c.shown.map((x) => x.observation.id)) }), '5 fired observations belong here; their SWOT wording is not written yet. They are on the Review Snapshot slide.');
    assert.equal(emptyBoxText('W', { composition: c, vm, rules: RULES, narrativeIds, observationsInDeck: false }), '5 fired observations belong here; their SWOT wording is not written yet.');
    assert.equal(emptyBoxText('S', { composition: c, vm, rules: RULES }), C14_EMPTY);
  });

  test('W-66b C-F2 as re-pinned by W-115a2: not applicable, error and coverage silence count as "could not be assessed", never "did not fire"', () => {
    const inp = input();
    // was: "Threats, the rules that feed it and did not fire: not applicable: PERF-06; error: DIV-08; a future outcome: CON-09."
    // D102: no engine outcome is printed; D109 / ticket check 19 amendment 3: a rule silent for coverage counts as "could not
    // be assessed"; the kind and status are read, never the reason's words.
    const notFired = [
      { kind: 'not-evaluated' as const, ruleId: 'PERF-06', ruleVersion: 1, missing: [{ key: 'k', path: 'perf.byFund', status: 'NOT APPLICABLE' as never, reason: 'x' }], reason: 'x' },
      { kind: 'error' as const, ruleId: 'DIV-08', ruleVersion: 1, reason: 'x' },
      { kind: 'silent' as const, ruleId: 'CON-09', ruleVersion: 1, status: 'PARTIAL COVERAGE' as const, reason: 'coverage below the gate' },
    ];
    const vm = { ...inp.vm, notTested: [] };
    const t = emptyStatus('T', { ...inp, vm, composition: { ...inp.composition, notFired } });
    assert.equal(t, 'Threats, the other tests behind it: 3 could not be assessed.', 'a zero part dropped (ticket check 19 amendment 9)');
    // no fired finding feeds the quadrant: D103's sentence, true there
    const none = { ...inp.composition, shown: inp.composition.shown.filter((x) => !x.observation.swot.includes('T')), notFired };
    assert.equal(emptyStatus('T', { ...inp, vm, composition: none }), 'Threats: no finding on the data supplied; 3 of the tests behind it could not be assessed.');
    // every feeding test fired
    assert.equal(emptyStatus('T', { ...inp, vm, composition: { ...inp.composition, notFired: [] } }), 'Threats: every other test of this review that feeds it fired.');
  });
});
