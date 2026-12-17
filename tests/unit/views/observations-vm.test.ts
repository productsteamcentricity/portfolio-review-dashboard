// covers: U-22 U-59 U-61 E-121 BR-5.1 BR-8.6 M5
// Section 3's view-model (app/src/views/observations-vm.ts, A28): the composition of one scope as the screen prints it. Every
// string is the composer's (compose.ts) or the engine's: the groups under the two root questions in the composition's order,
// the qualifiers apart, each observation's four parts and data-quality status, then what did not print (suppressed, not
// fired, problems). An analyst's edit keeps the evidence; an edit whose evidence fingerprint changed is kept and flagged.
// Synthetic books only: the world of tests/helpers/lookthrough-world.ts (as tests/unit/observations/adapter.test.ts) and typed
// metrics for DIV-03 (whose fund weights the overlap engine gives since W-71: tests/unit/observations/div-03-feed.test.ts).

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
  NOT_TESTED_HEADING, NOT_TESTED_ON_SCOPE, type ObservationEdit,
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

  test('not shown: DIV-03 silent with what it compared (W-71); CON-02 silent with its reason', () => {
    const all = observationsVM(familyRun().composition, {});
    // the returns rules (PERF-06, PERF-07, PERF-10) are not evaluated without returns: tests/unit/views/observations-perf.test.ts
    // W-60: DIV-08 and DIV-09 are not evaluated without the index proxies: tests/unit/views/observations-index.test.ts
    const vm = { ...all, notFired: all.notFired.filter((n) => !n.ruleId.startsWith('PERF-') && !/^DIV-0[89]$/.test(n.ruleId)) };
    assert.deepEqual(vm.notFired.map((n) => [n.ruleId, n.outcome]), [['DIV-03', 'silent'], ['CON-02', 'silent']]);
    // the family's pairs are 30.00, 25.00 and 10.00 (Papa, Quebec, Hotel); the fund of funds has no company list (one holding)
    assert.equal(vm.notFired[0]!.line, 'DIV-03, silent: trigger not met; no pair of the 3 funds with a company list is at or above 35.00%; 1 holding of a fund expected to hold equity has no company list and is outside the comparison');
    assert.equal(vm.notFired[1]!.reason, 'trigger not met');
    assert.deepEqual(vm.notFired.map((n) => n.line.slice(0, 31)), ['DIV-03, silent: trigger not met', 'CON-02, silent: trigger not met'], 'the outcome is not repeated');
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
  const funds = figure([0, 1].map((i) => ({ index: i, sourceKey: `scheme-${i}`, label: `Fund ${'AB'[i]}`, weightPct: 10, passive: false })));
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
  test('With Rebalancing is refused with the three checks of architecture §11 named, each not met without a plan (W-177)', () => {
    const r = rebalancingRefusal({ kind: 'empty' }, null, false, 'crore');
    assert.equal(r.length, 3);
    for (const x of r) assert.match(x.reason, /no rebalancing plan/);
  });
  test('the third group\'s heading is the rule bank\'s row 3, marked as a default awaiting the owner', () => {
    assert.equal(DRIVER_HEADING.both, 'Both, as rebalancing considerations');
    assert.match(BOTH_HEADING_NOTE, /default awaiting the owner/);
  });
  test('the SWOT is not on screen in this change: no quadrant and no "None identified" line (review V-44/V-45 B1)', () => {
    const vm = observationsVM(familyRun().composition, {});
    assert.equal(Object.hasOwn(vm, 'swot'), false);
    assert.doesNotMatch(JSON.stringify(vm), /None identified|Strengths|Weaknesses|Opportunities|Threats/);
  });
});

describe('a rule not run on the scope is never "silent" (review V-45 B2; the owner\'s ruling "Family only")', () => {
  // The reviewer's family: Alpha 5 of 11 = 45.45% of the family's MF book; Client A holds Alpha 4 of 5 = 80.00%.
  const fam = [
    row('Papa Flexi Cap Fund-Reg(G)', 4, A, 'North', 'Alpha Mutual Fund'), row('Quebec Large Cap Fund-Reg(G)', 1, A, 'South', 'Bravo Mutual Fund'),
    row('Romeo Value Fund-Reg(G)', 1, B, 'South', 'Alpha Mutual Fund'), row('Index One Fund-Reg(G)', 1, B, 'South', 'Charlie Mutual Fund'),
    row('Index Two Fund-Reg(G)', 1, B, 'South', 'Delta Mutual Fund'), row('Index Three Fund-Reg(G)', 1, B, 'South', 'Echo Mutual Fund'),
    row('Over One Fund-Reg(G)', 1, B, 'South', 'Foxtrot Mutual Fund'), row('Sierra Nameless Fund-Reg(G)', 1, B, 'South', 'Golf Mutual Fund'),
  ];
  const lt = lookthroughForReview(reviewOf(fam), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const vmOf = (key: string) => observationsVM(compositionFor({ result: lt, error: null }, key, 'RO', AS_OF).composition, {});

  test('the family: CON-01 fires on Alpha at 45.45%; nothing is "not tested"', () => {
    const vm = vmOf('family');
    const con01 = vm.groups.flatMap((g) => g.items).filter((c) => c.ruleId === 'CON-01');
    assert.deepEqual(con01.map((c) => c.parts.find((p) => p.label === 'Diagnosis')!.text), ['Alpha Mutual Fund runs 45.45% of the mutual fund book, past the 20% per-house cap.']);
    assert.deepEqual(vm.notTested, []);
  });

  test('Client A (Alpha at 80.00%) and every client and advisor: CON-01 and CON-02 "not tested on this scope", never silent', () => {
    const others = lt.scopes.filter((s) => s.basis.key !== 'family');
    assert.ok(others.some((s) => s.basis.key.startsWith('client:')) && others.some((s) => s.basis.key.startsWith('advisor:')));
    for (const s of others) {
      const vm = vmOf(s.basis.key);
      assert.deepEqual(vm.notTested.map((n) => n.ruleId), ['CON-01', 'CON-02'], s.basis.key);
      assert.deepEqual(vm.notTested.map((n) => n.line), ['CON-01, not tested on this scope: this rule is tested on the family only', 'CON-02, not tested on this scope: this rule is tested on the family only']);
      assert.equal(vm.notFired.some((n) => n.ruleId === 'CON-01' || n.ruleId === 'CON-02'), false, 'not counted among the rules not fired');
      assert.equal(vm.groups.flatMap((g) => g.items).some((c) => c.ruleId === 'CON-01' || c.ruleId === 'CON-02'), false);
    }
    assert.equal(NOT_TESTED_ON_SCOPE, 'not tested on this scope: this rule is tested on the family only');
    assert.match(NOT_TESTED_HEADING, /^Not tested on this scope/);
  });
});
