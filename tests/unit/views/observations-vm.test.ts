// covers: U-22 U-59 U-61 E-121 BR-5.1 BR-8.6 M5
// Section 3's view-model (app/src/views/observations-vm.ts, A28): the composition of one scope as the screen prints it. Every
// string is the composer's (compose.ts) or the engine's: the groups under the two root questions in the composition's order,
// the qualifiers apart, each observation's four parts and data-quality status, then what did not print (suppressed, not
// fired, problems). An analyst's edit keeps the evidence; an edit whose evidence fingerprint changed is kept and flagged.
// Synthetic books only: the world of tests/helpers/lookthrough-world.ts (as tests/unit/observations/adapter.test.ts) and typed
// metrics for DIV-03, whose fund weights no engine produces yet.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { shippedRules } from '../../../app/src/observations/rules/index.ts';
import type { Value } from '../../../app/src/model/value.ts';
import {
  BOTH_HEADING_NOTE, compositionFor, DRIVER_HEADING, editKeyOf, EVIDENCE_CHANGED, NO_LOOKTHROUGH_LEAD, observationsVM, rebalancingRefusal,
  SWOT_EMPTY, type ObservationEdit,
} from '../../../app/src/views/observations-vm.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, client: string, dist: string, amc: string, over: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', client, dist, amc, folio: `S${++folio}`, ...over, mv: cr * CR });
const A = 'Sample Client A';
const B = 'Sample Client B';
const BOOK = [
  row('Papa Flexi Cap Fund-Reg(G)', 1, A, 'North', 'HDFC'), row('Quebec Large Cap Fund-Reg(G)', 2, B, 'North', 'HDFC Mutual Fund'),
  row('Papa Flexi Cap Fund-Reg(G)', 1, B, '', 'HDFC Mutual Fund'), row('Hotel Aggressive Hybrid Fund-Reg(G)', 1, '', 'South', 'ICICI', { asset: 'Hybrid' }),
  row('Delta Corporate Bond Fund-Reg(G)', 3, A, 'South', 'SBI', { asset: 'Debt' }),
  row('HDFC Bank', 0.5, A, 'North', '', { product: 'Direct Equity' }), row('Tango Overseas Fund of Fund', 0.5, A, 'North', 'Axis', { cat: 'FoF' }),
];
const LT = lookthroughForReview(reviewOf(BOOK), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const AS_OF = '2026-09-30';
const familyRun = () => compositionFor({ result: LT, error: null }, 'family', 'RO', AS_OF);

describe('section 3 view-model on the real engines\' output (the adapter\'s world)', () => {
  test('the groups: risk first, in the composition\'s order; every part is the composer\'s string', () => {
    const { composition, lead } = familyRun();
    assert.equal(lead, null);
    const vm = observationsVM(composition, {});
    assert.deepEqual(vm.groups.map((g) => g.heading), [DRIVER_HEADING.risk]);
    const risk = vm.groups[0]!.items;
    assert.deepEqual(risk.map((c) => c.id), composition.shown.filter((c) => c.observation.driver === 'risk').map((c) => c.observation.id));
    for (const [i, card] of risk.entries()) {
      const c = composition.shown[i]!;
      assert.equal(card.text, c.text!.full);
      const want = [['Evidence', c.text!.parts.evidence], ['Diagnosis', c.text!.parts.diagnosis], ['Implication', c.text!.parts.implication], ['Action', c.text!.parts.action ?? '']];
      assert.deepEqual(card.parts.map((p) => [p.label, p.text]), want.filter(([, t]) => t !== ''), 'the parts in the rule bank\'s order; an empty part left out');
      assert.equal(card.status, c.observation.dataQuality.status);
      assert.equal(card.edit, null);
    }
    assert.deepEqual(risk.filter((c) => c.ruleId === 'CON-01').map((c) => c.parts.find((p) => p.label === 'Diagnosis')!.text), [
      'HDFC runs 47.06% of the mutual fund book, past the 20% per-house cap.', 'SBI runs 35.29% of the mutual fund book, past the 20% per-house cap.',
    ]);
  });

  test('not shown: DIV-03 not evaluated with the request named; CON-02 silent with its reason', () => {
    const vm = observationsVM(familyRun().composition, {});
    assert.deepEqual(vm.notFired.map((n) => [n.ruleId, n.outcome]), [['DIV-03', 'not evaluated'], ['CON-02', 'silent']]);
    assert.match(vm.notFired[0]!.missing.join(' '), /^overlap\.funds: NOT AVAILABLE IN SUPPLIED DATA: not produced by any engine yet: /);
    assert.equal(vm.notFired[1]!.reason, 'trigger not met');
    assert.deepEqual(vm.notFired.map((n) => n.line.slice(0, 42)), ['DIV-03, not evaluated: missing input funds', 'CON-02, silent: trigger not met'], 'the outcome is not repeated');
    assert.deepEqual(vm.problems, []);
  });

  test('no look-through data: every registered rule is "not evaluated", with its reason shown', () => {
    const { composition, lead } = compositionFor({ result: null, error: null }, 'family', 'RO', AS_OF);
    assert.equal(lead, NO_LOOKTHROUGH_LEAD);
    const vm = observationsVM(composition, {});
    assert.deepEqual(vm.groups, []);
    assert.deepEqual(vm.notFired.map((n) => [n.ruleId, n.outcome]), shippedRules().list().map((r) => [r.id, 'not evaluated']));
    for (const n of vm.notFired) assert.ok(n.missing.length > 0 && n.missing.every((m) => m.includes('this page carries no look-through data')), n.missing.join());
    const failed = compositionFor({ result: null, error: 'boom' }, 'family', 'RO', AS_OF);
    assert.equal(failed.lead, 'The observation rules are not evaluated: the look-through could not be computed: boom');
  });

  test('the same inputs give the same composition object (computed once per scope, mode and date)', () => {
    assert.equal(familyRun().composition, familyRun().composition);
  });
});

describe('the known answer of DIV-03: fires at 35.00%, silent at 34.99% (roadmap M5)', () => {
  const funds = figure([0, 1].map((i) => ({ index: i, sourceKey: `scheme-${i}`, label: `Fund ${'AB'[i]}`, weightPct: 10 })));
  const at = (pct: number) => composeRun(evaluateRules(shippedRules(), {
    scopeKey: 'family', mode: 'RO', asOf: AS_OF,
    metrics: { 'overlap.pairs': figure([{ a: 0, b: 1, pct, commonCompanies: 30 }]), 'overlap.funds': funds } as Record<string, Value<unknown>>,
  }), shippedRules());
  test('35.00 prints the pair under "What drives portfolio risk?", watch', () => {
    const vm = observationsVM(at(35), {});
    const card = vm.groups[0]!.items.find((c) => c.ruleId === 'DIV-03')!;
    assert.equal(vm.groups[0]!.heading, 'What drives portfolio risk?');
    assert.equal(card.parts[0]!.text, 'Fund A and Fund B share 35.00% of their holdings.');
    assert.equal(card.severity, 'watch');
  });
  test('34.99 prints nothing for DIV-03; it is listed as silent', () => {
    const vm = observationsVM(at(34.99), {});
    assert.equal(vm.groups.flatMap((g) => g.items).some((c) => c.ruleId === 'DIV-03'), false);
    assert.deepEqual(vm.notFired.find((n) => n.ruleId === 'DIV-03')?.outcome, 'silent');
  });
});

describe('the analyst\'s edits (U-61)', () => {
  const comp = familyRun().composition;
  const first = comp.shown[0]!;
  const edit = (over: Partial<ObservationEdit> = {}): ObservationEdit => ({
    key: editKeyOf(first.observation, comp.scopeKey), scopeKey: comp.scopeKey, ruleId: first.observation.ruleId,
    fingerprint: first.observation.fingerprint, textGenerated: first.text!.full, text: 'An analyst wording.', editedAt: '2026-12-04T10:00:00.000Z', ...over,
  });

  test('an edit shows the edited text; the evidence and the four parts stay the composer\'s', () => {
    const e = edit();
    const card = observationsVM(comp, { [e.key]: e }).groups[0]!.items[0]!;
    assert.deepEqual(card.edit, { text: 'An analyst wording.', editedAt: '2026-12-04T10:00:00.000Z', stale: false, note: null, lint: [] });
    assert.equal(card.text, first.text!.full);
    assert.deepEqual(card.parts, observationsVM(comp, {}).groups[0]!.items[0]!.parts);
  });

  test('an edit whose evidence fingerprint changed is kept and flagged "evidence changed, please re-check"', () => {
    const e = edit({ fingerprint: 'fp1_0000000000000000' });
    const card = observationsVM(comp, { [e.key]: e }).groups[0]!.items[0]!;
    assert.equal(card.edit?.stale, true);
    assert.equal(card.edit?.text, 'An analyst wording.');
    assert.equal(card.edit?.note, EVIDENCE_CHANGED);
  });

  test('an edit whose observation is no longer shown for the scope is kept, listed and flagged; another scope\'s edit is not listed', () => {
    const gone = edit({ key: 'CON-01@1:family:house-gone', fingerprint: 'fp1_0000000000000001' });
    const other = edit({ key: 'CON-01@1:client:x:house-a', scopeKey: 'client:x' });
    const vm = observationsVM(comp, { [gone.key]: gone, [other.key]: other });
    assert.deepEqual(vm.orphanEdits.map((o) => [o.ruleId, o.text, o.note]), [[first.observation.ruleId, 'An analyst wording.', EVIDENCE_CHANGED]]);
  });

  test('an edited text is linted and the findings shown, not blocking', () => {
    const e = edit({ text: 'A wording — with a dash, which could have been avoided.' });
    const card = observationsVM(comp, { [e.key]: e }).groups[0]!.items[0]!;
    assert.equal(card.edit?.text, e.text);
    assert.deepEqual(card.edit?.lint.map((l) => l.split(':')[0]), ['D-029 dash', 'hindsight']);
  });

  test('the edit key holds rule, version, scope and subject, not the fingerprint (so a changed fingerprint can be seen)', () => {
    assert.equal(editKeyOf(first.observation, 'family'), `${first.observation.ruleId}@${first.observation.ruleVersion}:family:${first.observation.subject ?? ''}`);
    assert.doesNotMatch(editKeyOf(first.observation, 'family'), /fp1_/);
  });
});

describe('mode selector and headings', () => {
  test('With Rebalancing is refused with the three checks of architecture §11 named, each not met before M8', () => {
    const r = rebalancingRefusal();
    assert.equal(r.length, 3);
    for (const x of r) assert.match(x.reason, /no rebalancing scenario/);
  });
  test('the third group\'s heading is the rule bank\'s row 3, marked as a default awaiting the owner', () => {
    assert.equal(DRIVER_HEADING.both, 'Both, as rebalancing considerations');
    assert.match(BOTH_HEADING_NOTE, /default awaiting the owner/);
  });
  test('SWOT: four quadrants from the composer; an empty one says "None identified on the data supplied"', () => {
    const vm = observationsVM(familyRun().composition, {});
    assert.deepEqual(vm.swot.map((q) => q.title), ['Strengths', 'Weaknesses', 'Opportunities', 'Threats']);
    const comp = familyRun().composition;
    for (const [i, q] of (['S', 'W', 'O', 'T'] as const).entries()) {
      assert.deepEqual(vm.swot[i]!.pointers, comp.swot[q].pointers.map((p) => p.text));
      assert.equal(vm.swot[i]!.empty, comp.swot[q].empty ? SWOT_EMPTY : null);
    }
  });
});
