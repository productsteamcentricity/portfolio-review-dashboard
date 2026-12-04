// covers: I-34 REQ-043 REQ-047 D-029 M5a
// Composition of a run (app/src/observations/compose.ts) and the Review Only snapshot slots (snapshot.ts), against
// known answers worked by hand from the rule bank §1.1 and §4 (materiality = share x weight x 100; weights action 1.0,
// attention 0.8, watch 0.5, positive 0.4; order by materiality then section; suppression; slide cap; SWOT four per
// quadrant; snapshot top 4 positive and top 6 attention or action). Example rules only: no rule of the rule bank.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defineRule, evaluateRules, isNumber } from '../../../app/src/observations/framework.ts';
import type { AnyRule, PartTemplates } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { reviewOnlySnapshotSlots } from '../../../app/src/observations/snapshot.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import type { ThresholdTable } from '../../../app/src/observations/thresholds.ts';
import type { ObservationDriver, ObservationSection, ObservationSeverity, SwotQuadrant } from '../../../app/src/model/observation.ts';
import { exampleInput, figure } from '../../helpers/observation-example-rule.ts';

type F = { label: string; severity: ObservationSeverity; share: number };

/** A test rule that fires one finding per entry, each about its own subject (the label). */
function rule(id: string, section: ObservationSection, driver: ObservationDriver, swot: SwotQuadrant[], fs: F[],
  extra: { suppresses?: string[]; templates?: { RO: PartTemplates; RB?: PartTemplates } } = {}): AnyRule {
  const pointerTemplates = Object.fromEntries(swot.map((q) => [q, `${q} pointer of {label}`]));
  return defineRule({
    id, version: 1, family: id.split('-')[0]!, modes: ['RO', 'RB'], section, driver, swot,
    inputs: { x: { path: 'example.pairPct', is: isNumber } },
    thresholds: [],
    pointerTemplates,
    templates: extra.templates ?? { RO: { diagnosis: 'Finding {label}.', evidence: 'It rests on the figure of {label},', implication: 'so it matters.' } },
    ...(extra.suppresses ? { suppresses: extra.suppresses } : {}),
    evaluate: (c) => fs.map((f) => ({
      severity: f.severity, affectedShare: f.share, subject: f.label, evidence: [c.evidence('x')], fills: { label: f.label },
    })),
  });
}

// Seven findings in three sections (construction, concentration, performance); DIV-01 suppresses DIV-04.
const RULES: AnyRule[] = [
  rule('DIV-01', 'construction', 'risk', ['W', 'O'], [{ label: 'f1', severity: 'attention', share: 0.5 }], { suppresses: ['DIV-04'] }),
  rule('CON-01', 'concentration', 'risk', ['W', 'T'], [{ label: 'f2', severity: 'action', share: 0.3 }, { label: 'f3', severity: 'watch', share: 0.6 }]),
  rule('PERF-01', 'performance', 'return', ['S'], [{ label: 'f4', severity: 'positive', share: 1 }]),
  rule('PERF-02', 'performance', 'return', ['W', 'O'], [{ label: 'f5', severity: 'watch', share: 0.2 }, { label: 'f6', severity: 'attention', share: 0.1 }]),
  rule('DIV-04', 'construction', 'risk', ['W'], [{ label: 'f7', severity: 'action', share: 0.25 }]),
];
const table = (max: number, min: number): ThresholdTable =>
  ({ ...OBSERVATION_THRESHOLDS, values: { ...OBSERVATION_THRESHOLDS.values, per_slide_max: max, per_slide_min: min } });
const compose = (rules: AnyRule[] = RULES, t: ThresholdTable = table(4, 3), mode: 'RO' | 'RB' = 'RO') =>
  composeRun(evaluateRules(rules, exampleInput({ 'example.pairPct': figure(40) }, mode)), rules, t);
const labels = (xs: readonly { observation: { subject?: string } }[]) => xs.map((x) => x.observation.subject);

describe('seven findings, three sections, one suppressed, a cap of four (worked by hand)', () => {
  // f1 0.5 x 0.8 = 40, f4 1 x 0.4 = 40 (tie: construction before performance), f2 0.3 x 1 = 30, f3 0.6 x 0.5 = 30 (tie,
  // same rule: finding order), f7 0.25 x 1 = 25 but suppressed by DIV-01, f5 0.2 x 0.5 = 10, f6 0.1 x 0.8 = 8.
  const c = compose();

  test('printed order and materiality', () => {
    assert.deepEqual(labels(c.shown), ['f1', 'f4', 'f2', 'f3', 'f5', 'f6']);
    assert.deepEqual(c.shown.map((x) => Math.round(x.materiality * 1e9) / 1e9), [40, 40, 30, 30, 10, 8]);
  });

  test('the suppressed one, with its reason', () => {
    assert.deepEqual(labels(c.suppressed), ['f7']);
    assert.equal(c.suppressed[0]!.suppressedReason, 'suppressed by DIV-01 (one rule, one sentence family)');
  });

  test('the slide takes the first four, grouped risk then return; the rest overflow to the screen and sheet', () => {
    assert.deepEqual(c.narrative.slide.map((g) => [g.driver, labels(g.items)]), [['risk', ['f1', 'f2', 'f3']], ['return', ['f4']]]);
    assert.deepEqual(labels(c.narrative.overflow), ['f5', 'f6']);
    assert.equal(c.narrative.belowSlideMin, false);
  });

  test('SWOT: four per quadrant by materiality', () => {
    const q = (k: SwotQuadrant) => c.swot[k].pointers.map((p) => p.text);
    assert.deepEqual(q('S'), ['S pointer of f4']);
    assert.deepEqual(q('W'), ['W pointer of f1', 'W pointer of f2', 'W pointer of f3', 'W pointer of f5']);
    assert.deepEqual(q('O'), ['O pointer of f1', 'O pointer of f5', 'O pointer of f6']);
    assert.deepEqual(q('T'), ['T pointer of f2', 'T pointer of f3']);
    assert.equal(c.swot.S.empty, false);
  });

  test('text: the parts filled and joined; the lint is clean', () => {
    assert.equal(c.shown[0]!.text!.full, 'Finding f1. It rests on the figure of f1, so it matters.');
    assert.deepEqual(c.lint, []);
  });

  test('Review Only snapshot: top positive, top attention or action, the three families', () => {
    const s = reviewOnlySnapshotSlots(c);
    assert.deepEqual(labels(s.working), ['f4']);
    assert.deepEqual(labels(s.attention), ['f1', 'f2', 'f6']);
    assert.deepEqual(s.families.map((f) => [f.family, f.firedIds.length, f.neutralFactNeeded]),
      [['concentration', 2, false], ['overlap', 1, false], ['fund-quality', 0, true]]);
  });
});

describe('caps and slots from the documents', () => {
  test('the approved table\'s per_slide_max 8 and min 6: six shown narrative findings all go on the slide; five are below the minimum', () => {
    const c = compose(RULES, OBSERVATION_THRESHOLDS);
    assert.equal(c.narrative.slideMax, 8);
    assert.deepEqual(c.narrative.overflow, []);
    assert.equal(c.narrative.belowSlideMin, false);
    // Without PERF-02 (f5, f6) and DIV-04 (suppressed anyway): f1, f2, f3, f4 = four, below six.
    assert.equal(compose(RULES.slice(0, 3), OBSERVATION_THRESHOLDS).narrative.belowSlideMin, true);
  });

  test('a sentence of eight or more words repeated across the composition is reported', () => {
    const same = { RO: { diagnosis: 'Finding {label}.', evidence: 'It rests on one figure,', implication: 'so it matters a great deal.' } };
    const c = compose([rule('DIV-02', 'construction', 'risk', [], [{ label: 'a', severity: 'watch', share: 0.2 }, { label: 'b', severity: 'watch', share: 0.1 }], { templates: same })]);
    assert.deepEqual(c.lint.map((l) => [l.rule, l.text]), [['repeated sentence', 'Finding b. It rests on one figure, so it matters a great deal.']]);
  });

  test('nine narrative findings: eight on the slide, one overflows', () => {
    const fs: F[] = Array.from({ length: 9 }, (_, i) => ({ label: `g${i + 1}`, severity: 'watch', share: (9 - i) / 100 }));
    const c = compose([rule('DIV-02', 'construction', 'risk', [], fs)], OBSERVATION_THRESHOLDS);
    assert.deepEqual(labels(c.narrative.slide[0]!.items), ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8']);
    assert.deepEqual(labels(c.narrative.overflow), ['g9']);
  });

  test('snapshot: four positives and six attention at most; driver none stays out of the narrative', () => {
    const pos: F[] = Array.from({ length: 5 }, (_, i) => ({ label: `p${i + 1}`, severity: 'positive', share: (5 - i) / 10 }));
    const att: F[] = Array.from({ length: 7 }, (_, i) => ({ label: `a${i + 1}`, severity: 'attention', share: (7 - i) / 10 }));
    const c = compose([rule('POS-01', 'working', 'risk', ['S'], pos), rule('ALL-01', 'allocation', 'risk', ['W'], att),
      rule('DQ-01', 'data-quality', 'none', [], [{ label: 'q1', severity: 'watch', share: 1 }])], OBSERVATION_THRESHOLDS);
    const s = reviewOnlySnapshotSlots(c);
    assert.deepEqual(labels(s.working), ['p1', 'p2', 'p3', 'p4']);
    assert.deepEqual(labels(s.attention), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    assert.deepEqual(labels(c.qualifiers), ['q1']);
    assert.ok(c.narrative.slide.every((g) => g.driver !== 'none'));
    assert.equal(c.swot.O.empty, true);
    assert.throws(() => reviewOnlySnapshotSlots(compose(RULES, OBSERVATION_THRESHOLDS, 'RB')), /M8/);
  });

  test('synthesis is always last, whatever its materiality', () => {
    const c = compose([rule('DIV-02', 'construction', 'risk', [], [{ label: 'low', severity: 'watch', share: 0.01 }]),
      rule('SYN-01', 'synthesis', 'both', [], [{ label: 'syn', severity: 'action', share: 1 }])], OBSERVATION_THRESHOLDS);
    assert.deepEqual(labels(c.shown), ['low', 'syn']);
  });
});

describe('text and lint inside the composition', () => {
  const tpl = (p: Partial<PartTemplates>): { RO: PartTemplates; RB: PartTemplates } => ({
    RO: { diagnosis: 'Finding {label}.', evidence: 'It rests on {figure},', implication: 'so it matters.', ...p },
    RB: { diagnosis: 'RB finding {label}.', evidence: 'It rests on {figure},', implication: 'so it matters.', ...p },
  });
  const one = (t: ReturnType<typeof tpl>, mode: 'RO' | 'RB' = 'RO') =>
    compose([rule('DIV-02', 'construction', 'risk', [], [{ label: 'f', severity: 'watch', share: 0.1 }], { templates: t })], OBSERVATION_THRESHOLDS, mode);

  // W-53c (rule bank §4 item 1, "a sentence is emitted only if every placeholder is filled"): the part is left out; only
  // when no part is left is the observation withheld, and its reason never carries a raw placeholder.
  test('a core part with an unfilled placeholder is left out; with no part left the observation is withheld, with the reason', () => {
    const c = one(tpl({}));
    assert.equal(c.shown[0]!.text!.full, 'Finding f. so it matters.');
    assert.equal(c.shown[0]!.text!.parts.evidence, '');
    const none = one(tpl({ diagnosis: 'Finding {missing}.', implication: '' }));
    assert.equal(none.shown.length, 0);
    assert.equal(none.suppressed[0]!.suppressedReason, 'gate failed: the diagnosis part needs the fill missing, which is not available; the evidence part needs the fill figure, which is not available');
  });

  test('an action with an unfilled placeholder is dropped; RB uses its own templates', () => {
    const c = one(tpl({ evidence: 'It rests on one figure,', action: 'Consider {missing}.' }), 'RB');
    assert.equal(c.shown[0]!.text!.full, 'RB finding f. It rests on one figure, so it matters.');
    assert.equal(c.shown[0]!.text!.parts.action, undefined);
  });

  test('a text that fails the lint is reported and printed unchanged', () => {
    const c = one(tpl({ evidence: 'It rests on one figure — a big one,' }));
    assert.equal(c.shown[0]!.text!.full, 'Finding f. It rests on one figure — a big one, so it matters.');
    assert.deepEqual(c.lint.map((l) => l.rule), ['D-029 dash']);
  });

  test('stable: the same output twice and in three time zones', () => {
    const before = process.env['TZ'];
    const outs = ['Asia/Kolkata', 'UTC', 'America/Los_Angeles'].map((tz) => { process.env['TZ'] = tz; return JSON.stringify(compose()); });
    if (before === undefined) delete process.env['TZ']; else process.env['TZ'] = before;
    assert.equal(new Set(outs).size, 1);
    assert.equal(JSON.stringify(compose()), outs[0]);
  });
});
