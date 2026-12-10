// covers: I-34 M5b OD-1 CON-01 E-121 E-86
// W-96: a Review Only observation of CON-01 prints its figures and diagnosis, not the action sentence. The owner's ruling of
// 8 Dec 2026, "Drop it in Review Only (Recommended)": a Review Only output prints the finding's figures and diagnosis but not
// the action sentence; the sentence stays for the rebalancing review (app/src/observations/rules/con-01.ts, RO and RB sets).
// Through the real composer, the section 3 view-model, the C-13 text (deckTextOf), the Observations sheet row and a C-07
// render. Synthetic books only: house names are placeholders.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import type { ObservationMode } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { observationsVM, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { c07Facts, partsText, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { OBSERVATIONS_HEADERS, observationsSheet } from '../../../app/src/exports/xlsx/sheets/observations.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { deckOf, MARKER } from '../../exports/pptx/sheet-deck.ts';
import { standardVM } from '../../exports/pptx/sample-vm.ts';

const DIAG = 'House A runs 24.57% of the mutual fund book, past the 20% per-house cap.';
const IMPL = 'A manager exit, process change or strategy drift at that house would move the whole portfolio.';
const ACTION = 'Trimming toward the cap would cut house-level risk without disturbing the asset mix.';
const BEFORE = `${DIAG} ${IMPL} ${ACTION}`;
const AFTER = `${DIAG} ${IMPL}`;

const houses = (...rows: Array<[string, number]>): Value<unknown> =>
  figure(rows.map(([name, pct]) => ({ key: name.toLowerCase().replace(/ /g, '-'), name, pct })));
const compose = (rules: AnyRule[], metrics: Record<string, Value<unknown>>, mode: ObservationMode = 'RO', scopeKey = 'family') =>
  composeRun(evaluateRules(rules, { scopeKey, mode, asOf: '2026-09-30', metrics } as never), rules);
const con01 = (mode: ObservationMode = 'RO', ...rows: Array<[string, number]>) =>
  compose([CON_01], { 'amc.rows': houses(...(rows.length ? rows : [['House A', 24.567] as [string, number]])) }, mode);
const cardsOf = (c: ReturnType<typeof compose>, edits: Record<string, ObservationEdit> = {}) =>
  observationsVM(c, edits, [CON_01, CON_02]).groups.flatMap((g) => g.items);
const sheetRows = (c: ReturnType<typeof compose>, edits: Record<string, ObservationEdit> = {}) => {
  const spec = observationsSheet({ scopeLabel: 'Family', vm: observationsVM(c, edits, [CON_01, CON_02]), lead: null }, { asOnText: '30 Sep 2026', label: () => '' });
  const h = spec.columns.map((x) => x.header);
  const at = (name: string) => h.indexOf(name);
  return spec.rows.filter((r) => r[at(OBSERVATIONS_HEADERS.ruleId)]?.v !== undefined)
    .map((r) => Object.fromEntries(h.map((name, i) => [name, r[i]?.v ?? null])) as Record<string, unknown>);
};

describe('W-96 CON-01 in Review Only: no action sentence (the owner\'s ruling "Drop it in Review Only")', () => {
  test('one house above the cap, RO: the text, the card\'s parts, the C-13 text and the sheet row', () => {
    const c = con01('RO');
    assert.deepEqual(c.shown.map((x) => x.text?.full), [AFTER]);
    assert.equal(c.shown[0]!.text!.parts.action, undefined, 'the RO set has no action part');
    const [card] = cardsOf(c);
    assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Diagnosis', DIAG], ['Implication', IMPL]]);
    assert.equal(card!.text, AFTER);
    assert.equal(partsText(card!), `Diagnosis: ${DIAG} Implication: ${IMPL}`, 'the C-07 attention row: no "Action:" label');
    assert.deepEqual(deckTextOf(card!), { text: AFTER, edited: false, setAside: null }, 'C-13');
    const rows = sheetRows(c).filter((r) => r[OBSERVATIONS_HEADERS.ruleId] === 'CON-01');
    assert.equal(rows.length, 1);
    assert.equal(rows[0]![OBSERVATIONS_HEADERS.generated], AFTER);
    assert.equal(rows[0]![OBSERVATIONS_HEADERS.slide], AFTER, 'the sheet\'s Slide Text is the slide\'s');
  });

  test('two houses above the cap: two cards, neither with the sentence', () => {
    const cards = cardsOf(con01('RO', ['House A', 24], ['House B', 21]));
    assert.deepEqual(cards.map((x) => x.text), [
      `House A runs 24.00% of the mutual fund book, past the 20% per-house cap. ${IMPL}`,
      `House B runs 21.00% of the mutual fund book, past the 20% per-house cap. ${IMPL}`,
    ]);
    assert.ok(cards.every((x) => !x.parts.some((p) => p.label === 'Action')));
  });

  test('the same in RB: the sentence stays for the rebalancing review', () => {
    const c = con01('RB');
    assert.deepEqual(c.shown.map((x) => x.text?.full), [BEFORE]);
    const [card] = cardsOf(c);
    assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Diagnosis', DIAG], ['Implication', IMPL], ['Action', ACTION]]);
    assert.equal(sheetRows(c).find((r) => r[OBSERVATIONS_HEADERS.ruleId] === 'CON-01')![OBSERVATIONS_HEADERS.slide], BEFORE);
  });

  test('a client\'s or an advisor\'s scope, and a house exactly at the cap: silent, as before', () => {
    for (const scopeKey of ['client:c1', 'advisor:d1']) {
      assert.deepEqual(compose([CON_01], { 'amc.rows': houses(['House A', 30]) }, 'RO', scopeKey).shown, []);
    }
    assert.deepEqual(con01('RO', ['House A', 20]).shown, []);
  });

  test('an analyst\'s edit holding the words "Trimming toward the cap" prints as typed (free text)', () => {
    const c = con01('RO');
    const [card] = cardsOf(c);
    const typed = `${AFTER} Trimming toward the cap is for the next meeting.`;
    const edit: ObservationEdit = { key: card!.key, scopeKey: 'family', ruleId: 'CON-01', fingerprint: card!.fingerprint, textGenerated: AFTER, text: typed, editedAt: '2026-12-10T10:00:00Z' };
    const [edited] = cardsOf(c, { [card!.key]: edit });
    assert.deepEqual(deckTextOf(edited!), { text: typed, edited: true, setAside: null });
    assert.equal(sheetRows(c, { [card!.key]: edit }).find((r) => r[OBSERVATIONS_HEADERS.ruleId] === 'CON-01')![OBSERVATIONS_HEADERS.slide], typed);
  });

  test('an edit made before the change (its textGenerated holds the sentence) is not stale: the fingerprint did not move', () => {
    const c = con01('RO');
    const [card] = cardsOf(c);
    const edit: ObservationEdit = { key: card!.key, scopeKey: 'family', ruleId: 'CON-01', fingerprint: card!.fingerprint, textGenerated: BEFORE, text: BEFORE, editedAt: '2026-12-07T10:00:00Z' };
    const [edited] = cardsOf(c, { [card!.key]: edit });
    assert.equal(edited!.fingerprint, card!.fingerprint);
    assert.deepEqual(deckTextOf(edited!), { text: BEFORE, edited: true, setAside: null }, 'a stored edit prints as typed (follow-up)');
  });

  test('CON-02 in RO: unchanged word for word (its implication is kept, item 22)', () => {
    const c = compose([CON_02], { 'amc.rows': houses(['House A', 19], ['House B', 15], ['House C', 10]), 'amc.top2Pct': figure(34) });
    assert.deepEqual(c.shown.map((x) => x.text?.full), [
      'House A at 19.00% and House B at 15.00%: neither breaches the cap, but together they are more than a third of the '
      + 'mutual fund book, so new money is better directed to other houses.',
    ]);
  });

  test('C-07: the CON-01 attention row reads "Diagnosis: ... Implication: ..." and no slide text holds "trim"', async () => {
    const c = con01('RO', ['House A', 24.567], ['House B', 21]);
    const vm = observationsVM(c, {}, RULES);
    const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap: null, overlapWhy: 'this page carries no look-through for this scope' });
    const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts, rules: RULES }, opts));
    const shapes = inv.slides[0]!.shapes;
    const rows = shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text.split(String.fromCharCode(10))[0]!);
    assert.deepEqual(rows.filter((r) => r.includes('per-house cap')), [
      `Diagnosis: ${DIAG} Implication: ${IMPL}`,
      `Diagnosis: House B runs 21.00% of the mutual fund book, past the 20% per-house cap. Implication: ${IMPL}`,
    ]);
    assert.deepEqual(shapes.filter((o) => /\btrim|Action:/i.test(o.text)).map((o) => o.name), []);
  });
});
