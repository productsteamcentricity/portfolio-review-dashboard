// covers: I-34 M5b D-029 E-132
// W-116: PERF-07 prints its evidence. D18 and D28 (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he
// can overturn them): an evidence part '{evidence_list}.' in both sets, one label Evidence item per fund of the pairs holding
// PERF-06's own 3Y line, the named funds' lines joined with "; ". D29 (the Moderator's decision under the owner's delegation
// of 10 Dec 2026 (he can overturn it); a rule threshold, not only wording): PERF-07 uses PERF-06's own "in line" band
// (PERF_06_LAG_HUNDREDTHS, printedGapHundredths); a fund inside it is dropped from both lists; the sentence prints when a
// fund outside the band remains on each side and is withheld (the existing "gate failed" path) when a side is empty.
// Through the real chain: rule, composer, section 3's view-model, the Review Snapshot (C-07), the Observations slide (C-13)
// and the Observations sheet, in Review Only and in the rebalancing set. Synthetic fund names; benchmark names as the
// repository's performance config spells them.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { aheadOrLevelLine, behindLine, PERF_06, PERF_06_LAG_HUNDREDTHS } from '../../../app/src/observations/rules/perf-06.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import type { ObservationMode } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { observationsVM, type ObservationCard, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf, renderC13, c13Included } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { c07Facts, CONTINUED_C13, partsText, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckWords } from '../../../app/src/commentary/observations.ts'; // CR-0041: the sheet's Slide Text is in the slide's words
import { OBSERVATIONS_HEADERS, observationsSheet } from '../../../app/src/exports/xlsx/sheets/observations.ts';
import { MAX_CELL_TEXT } from '../../../app/src/exports/xlsx/xml.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { deckOf, MARKER } from '../../exports/pptx/sheet-deck.ts';
import { standardVM } from '../../exports/pptx/sample-vm.ts';

const NL = String.fromCharCode(10);
const BENCH = 'Nifty 500 - TRI';
type F = { key: string; name: string; r3y?: number; pct: number; bm3y?: number | null; bench?: string | null };
const rowOf = (f: F, bm: number) => ({
  key: f.key, name: f.name, category: 'Flexi Cap Fund', bench: f.bench === undefined ? BENCH : f.bench,
  ...(f.r3y !== undefined ? { r3y: f.r3y } : {}), ...(f.bm3y === null ? {} : { bm3y: f.bm3y ?? bm }),
});
const metricsOf = (funds: F[], bm = 12): Record<string, Value<unknown>> => ({
  'perf.byFund': figure(funds.map((f) => rowOf(f, bm))),
  'quants.fundShare': figure(funds.map((f) => ({ key: f.key, pct: f.pct }))),
});
const RULE_SET: AnyRule[] = [PERF_07];
const compose = (funds: F[], mode: ObservationMode = 'RO', bm = 12): Composition =>
  composeRun(evaluateRules(RULE_SET, { scopeKey: 'family', mode, asOf: '2026-10-31', metrics: metricsOf(funds, bm) } as never), RULE_SET);
const cardsOf = (c: Composition, edits: Record<string, ObservationEdit> = {}): ObservationCard[] =>
  observationsVM(c, edits, RULE_SET).groups.flatMap((g) => g.items);
const sheetOf = (c: Composition, edits: Record<string, ObservationEdit> = {}) => {
  const spec = observationsSheet({ scopeLabel: 'Family', vm: observationsVM(c, edits, RULE_SET), lead: null }, { asOnText: '31 Oct 2026', label: () => '' });
  const h = spec.columns.map((x) => x.header);
  return spec.rows.map((r) => Object.fromEntries(h.map((name, i) => [name, r[i]?.v ?? null])) as Record<string, unknown>);
};
const p7Rows = (c: Composition) => sheetOf(c).filter((r) => r[OBSERVATIONS_HEADERS.ruleId] === 'PERF-07');
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
async function c07Of(c: Composition, edits: Record<string, ObservationEdit> = {}) {
  const vm = observationsVM(c, edits, RULES);
  const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap: null, overlapWhy: 'this page carries no look-through for this scope' });
  const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts, rules: RULES }, opts));
  const shapes = inv.slides.flatMap((s) => s.shapes);
  return { result, rows: shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text.split(NL)[0]!) };
}
async function c13Of(c: Composition, edits: Record<string, ObservationEdit> = {}) {
  const vm = observationsVM(c, edits, RULES);
  const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
  return { result, slides: inv.slides.length, text: inv.slides.flatMap((s) => s.shapes).map((o) => o.text).join(NL) };
}

// The hand example (a): four funds on one benchmark at 12.00.
//   Alpha 50% 8.00 (4.00 pp behind), Gamma 30% 11.95 (0.05 pp behind: inside the band), Beta 10% 15.00 (3.00 pp ahead),
//   Delta 5% 12.05 (0.05 pp ahead: inside the band). Pairs (higher share, 3Y gap of 3.00 or more): Alpha-Beta 7.00,
//   Alpha-Delta 4.05, Alpha-Gamma 3.95, Gamma-Beta 3.05 fire; Gamma-Delta 0.10 and Beta-Delta -2.95 do not. Weak: Alpha,
//   Gamma; strong: Beta, Delta (Gamma is weak, so not strong). After the band: Alpha lags, Beta beat; Gamma and Delta are
//   not named and have no line in the evidence part.
const ALPHA: F = { key: 'a', name: 'Alpha Fund', r3y: 8, pct: 50 };
const GAMMA: F = { key: 'g', name: 'Gamma Fund', r3y: 11.95, pct: 30 };
const BETA: F = { key: 'b', name: 'Beta Fund', r3y: 15, pct: 10 };
const DELTA: F = { key: 'd', name: 'Delta Fund', r3y: 12.05, pct: 5 };
const HAND = [ALPHA, GAMMA, BETA, DELTA];
const L_ALPHA = 'Alpha Fund 3Y: 8.00% against Nifty 500 - TRI 12.00%, 4.00 pp behind';
const L_BETA = 'Beta Fund 3Y: 15.00% against Nifty 500 - TRI 12.00%, 3.00 pp ahead';
const EV = `${L_ALPHA}; ${L_BETA}.`;
const SENT_RO = 'Alpha Fund lag the same benchmark that Beta Fund beat.';
const SENT_RB = 'Alpha Fund lag the same benchmark that Beta Fund beat comfortably: the better Flexi Cap Fund managers are carrying the smaller cheques.';
const GATE = 'gate failed: the diagnosis part needs the fill weak_list, which is not available; the evidence part needs the fill evidence_list, which is not available';

describe('W-116 (a) the hand example: the band drops Gamma (0.05 behind) and Delta (0.05 ahead); Alpha and Beta are named with their lines', () => {
  test('the finding: every fund of the pairs keeps its items, each with PERF-06\'s 3Y line (in line / behind / ahead)', () => {
    const c = compose(HAND);
    const o = c.shown[0]!.observation;
    assert.deepEqual(o.evidence.filter((e) => e.unit === 'label').map((e) => [e.metric, e.value]), [
      ['perf.byFund[a].r3y-vs-bm3y', L_ALPHA],
      ['perf.byFund[g].r3y-vs-bm3y', 'Gamma Fund 3Y: 11.95% against Nifty 500 - TRI 12.00%, in line (0.05 pp behind)'],
      ['perf.byFund[b].r3y-vs-bm3y', L_BETA],
      ['perf.byFund[d].r3y-vs-bm3y', 'Delta Fund 3Y: 12.05% against Nifty 500 - TRI 12.00%, 0.05 pp ahead'],
    ]);
    // each fund: 3Y, share, then its line; the r3y and share items as before
    assert.deepEqual(o.evidence.map((e) => e.metric), ['a', 'g', 'b', 'd'].flatMap((k) => [`perf.byFund[${k}].r3y`, `quants.fundShare[${k}]`, `perf.byFund[${k}].r3y-vs-bm3y`]));
    // the printed lines are PERF-06's helpers' output for the same rows, byte for byte
    assert.equal(L_ALPHA, behindLine(rowOf(ALPHA, 12) as never, '3Y'));
    assert.equal(L_BETA, aheadOrLevelLine(rowOf(BETA, 12) as never, '3Y'));
    assert.equal(PERF_06_LAG_HUNDREDTHS, 10);
  });

  for (const [mode, sent] of [['RO', SENT_RO], ['RB', SENT_RB]] as const) {
    test(`${mode}: text, screen card, C-07 row (sentence first), C-13 bullet, sheet cells`, async () => {
      const c = compose(HAND, mode);
      assert.deepEqual(c.shown.map((x) => x.text?.full), [`${sent} ${EV}`]);
      const [card] = cardsOf(c);
      assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Evidence', EV], ['Diagnosis', sent]]);
      assert.equal(partsText(card!), `Diagnosis: ${sent} Evidence: ${EV}`);
      assert.deepEqual(deckTextOf(card!), { text: `${sent} ${EV}`, edited: false, setAside: null });
      // the lines name exactly the sentence's funds, in its order; Gamma and Delta appear nowhere in the text
      assert.doesNotMatch(card!.text!, /Gamma|Delta/);
      if (mode === 'RO') assert.equal((await c07Of(c)).rows[0], `Diagnosis: ${sent} Evidence: ${EV}`);
      else await assert.rejects(c07Of(c), /C-07: the With Rebalancing variant is not built/);
      const s13 = await c13Of(c);
      assert.ok(s13.text.includes(`${sent} ${EV}`), s13.text);
      const [r] = p7Rows(c);
      assert.equal(r![OBSERVATIONS_HEADERS.evidence], EV);
      assert.equal(r![OBSERVATIONS_HEADERS.generated], `${sent} ${EV}`);
      assert.equal(r![OBSERVATIONS_HEADERS.slide], deckWords(`${sent} ${EV}`));
    });
  }

  test('a cross-check on the real chain: PERF-06 on the same rows prints the same 3Y line for Alpha', () => {
    const run = evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': figure(HAND.map((f) => rowOf(f, 12))) } } as never);
    const p6 = composeRun(run, [PERF_06]).shown.flatMap((x) => x.observation.evidence.map((e) => e.value));
    assert.ok(p6.includes(L_ALPHA), JSON.stringify(p6));
  });
});

describe('W-116 (b) the truth table (RO and RB)', () => {
  const withheld = (funds: F[], mode: ObservationMode = 'RO') => {
    const c = compose(funds, mode);
    assert.equal(c.shown.length, 0, JSON.stringify(c.shown.map((x) => x.text?.full)));
    assert.equal(c.suppressed.length, 1);
    return c;
  };
  for (const mode of ['RO', 'RB'] as const) {
    test(`${mode}: the weak side empty after the band (Alpha 0.05 pp behind): withheld, the existing gate-failed path, the evidence items listed`, async () => {
      const funds: F[] = [{ ...ALPHA, r3y: 11.95, pct: 60 }, { ...BETA, pct: 40 }];
      const c = withheld(funds, mode);
      assert.equal(c.suppressed[0]!.suppressedReason, GATE);
      const vm = observationsVM(c, {}, RULE_SET);
      assert.deepEqual(vm.groups, []);
      assert.deepEqual(vm.suppressed[0]!.evidence, [
        'perf.byFund[a].r3y 11.95 (pct)', 'quants.fundShare[a] 60.00 (pct)', 'Alpha Fund 3Y: 11.95% against Nifty 500 - TRI 12.00%, in line (0.05 pp behind)',
        'perf.byFund[b].r3y 15.00 (pct)', 'quants.fundShare[b] 40.00 (pct)', L_BETA,
      ]);
      // C-07: the family's status row says a finding fired and is not in the deck; C-13 has no slide
      // W-115a1 re-pin (D37 as revised by D109; ticket check 19 amendments 5, 6): no rule id, no composer reason on the slide
      // (the screen keeps the reason: vm.suppressed above)
      if (mode === 'RO') {
        const s7 = await c07Of(c);
        assert.ok(s7.rows.includes('Fund quality: 1 finding; its text is not in this deck.'), s7.rows.join(' | '));
      } else await assert.rejects(c07Of(c), /With Rebalancing variant is not built/);
      assert.equal(c13Included(observationsVM(c, {}, RULES)), false);
      // the sheet: no PERF-07 row (a suppressed finding is not a sheet row); its note says no observation is shown
      assert.deepEqual(p7Rows(c), []);
      assert.ok(sheetOf(c).some((r) => r[OBSERVATIONS_HEADERS.note] === 'No observation is shown for this scope.'));
    });
    test(`${mode}: the strong side empty after the band (Beta 0.05 pp ahead): withheld`, () => {
      const c = withheld([{ ...ALPHA, pct: 60 }, { ...BETA, r3y: 12.05, pct: 40 }], mode);
      assert.equal(c.suppressed[0]!.suppressedReason, GATE);
    });
  }

  test('the band\'s edge at printed precision: 0.10 pp behind lags and 0.10 pp ahead beats (outside the band, as PERF-06 judges 0.10); 0.09 is inside', () => {
    // a strong fund exactly 0.10 pp BEHIND (Alpha 11.90, strong to Heavy at 8.00) is on the wrong side outside the band:
    // withheld, as the W-75 gate withheld a strong fund not above the benchmark
    assert.equal(compose([{ key: 'h', name: 'Heavy Fund', r3y: 8, pct: 70 }, { ...ALPHA, r3y: 11.9, pct: 20 }, { ...BETA, r3y: 12.1, pct: 10 }]).shown.length, 0);
    // weak at exactly 0.10 behind: named
    const w10 = compose([{ ...ALPHA, r3y: 11.9, pct: 60 }, { ...BETA, pct: 40 }]);
    assert.deepEqual(w10.shown.map((x) => x.text?.full), ['Alpha Fund lag the same benchmark that Beta Fund beat. Alpha Fund 3Y: 11.90% against Nifty 500 - TRI 12.00%, 0.10 pp behind; Beta Fund 3Y: 15.00% against Nifty 500 - TRI 12.00%, 3.00 pp ahead.']);
    // weak at 0.09 behind: inside, withheld
    assert.equal(compose([{ ...ALPHA, r3y: 11.91, pct: 60 }, { ...BETA, pct: 40 }]).shown.length, 0);
    // strong at exactly 0.10 ahead: named; at 0.09 ahead: inside, withheld
    const s10 = compose([{ ...ALPHA, pct: 60 }, { ...BETA, r3y: 12.1, pct: 40 }]);
    assert.deepEqual(s10.shown.map((x) => x.text?.full), ['Alpha Fund lag the same benchmark that Beta Fund beat. Alpha Fund 3Y: 8.00% against Nifty 500 - TRI 12.00%, 4.00 pp behind; Beta Fund 3Y: 12.10% against Nifty 500 - TRI 12.00%, 0.10 pp ahead.']);
    assert.equal(compose([{ ...ALPHA, pct: 60 }, { ...BETA, r3y: 12.09, pct: 40 }]).shown.length, 0);
    // 11.905 prints 11.91 (the display rule): inside the band although the raw gap is 0.095
    assert.equal(compose([{ ...ALPHA, r3y: 11.905, pct: 60 }, { ...BETA, pct: 40 }]).shown.length, 0);
  });

  test('equal at printed precision (12.004 against 12.0041): level, inside the band, not named: withheld', () => {
    const c = withheld([{ ...ALPHA, r3y: 8, pct: 60 }, { ...BETA, r3y: 12.004, pct: 40, bm3y: 12.0041 }]);
    assert.equal(c.suppressed[0]!.suppressedReason, GATE);
    assert.ok(observationsVM(c, {}, RULE_SET).suppressed[0]!.evidence.includes('Beta Fund 3Y: 12.00% against Nifty 500 - TRI 12.00%, level'));
  });

  test('a missing 3Y figure: no benchmark 3Y on a named fund withholds (as before); no fund 3Y puts the fund in no group', () => {
    const c = withheld([{ ...ALPHA, pct: 60 }, { ...BETA, pct: 40, bm3y: null }]);
    assert.equal(c.suppressed[0]!.suppressedReason, GATE);
    // no line item for the fund without its benchmark's figure (never a guessed figure)
    assert.deepEqual(c.suppressed[0]!.observation.evidence.filter((e) => e.unit === 'label').map((e) => e.metric), ['perf.byFund[a].r3y-vs-bm3y']);
    const r = evaluateRules(RULE_SET, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: metricsOf([{ ...ALPHA, pct: 60 }, { key: 'b', name: 'Beta Fund', pct: 40 }]) } as never);
    assert.equal(r.results[0]!.kind, 'silent');
  });

  test('different benchmarks: withheld (as before); each line names its own benchmark in the item list', () => {
    const c = withheld([{ ...ALPHA, pct: 60 }, { ...BETA, pct: 40, bench: 'Nifty 100 - TRI' }]);
    assert.equal(c.suppressed[0]!.suppressedReason, GATE);
    assert.ok(observationsVM(c, {}, RULE_SET).suppressed[0]!.evidence.includes('Beta Fund 3Y: 15.00% against Nifty 100 - TRI 12.00%, 3.00 pp ahead'));
  });

  test('the wrong side outside the band (a weak fund 2.00 pp ahead of the benchmark): withheld as before (the W-75 gate kept)', () => {
    const c = withheld([{ ...ALPHA, pct: 60, bm3y: 6 }, { ...BETA, pct: 40, bm3y: 6 }]);
    assert.equal(c.suppressed[0]!.suppressedReason, GATE);
  });

  test('two weak funds outside the band: weak first, then strong, in the sentence\'s order', () => {
    const c = compose([ALPHA, { ...GAMMA, r3y: 9 }, BETA]);
    assert.deepEqual(c.shown.map((x) => x.text?.full), [
      'Alpha Fund and Gamma Fund lag the same benchmark that Beta Fund beat. Alpha Fund 3Y: 8.00% against Nifty 500 - TRI 12.00%, 4.00 pp behind; Gamma Fund 3Y: 9.00% against Nifty 500 - TRI 12.00%, 3.00 pp behind; Beta Fund 3Y: 15.00% against Nifty 500 - TRI 12.00%, 3.00 pp ahead.',
    ]);
  });

  test('negatives print with a hyphen-minus (A -4.00 and B -0.50 against -2.00)', () => {
    const c = compose([{ key: 'a', name: 'A Fund', r3y: -4, pct: 20 }, { key: 'b', name: 'B Fund', r3y: -0.5, pct: 5 }], 'RO', -2);
    assert.deepEqual(c.shown.map((x) => x.text?.full), [
      'A Fund lag the same benchmark that B Fund beat. A Fund 3Y: -4.00% against Nifty 500 - TRI -2.00%, 2.00 pp behind; B Fund 3Y: -0.50% against Nifty 500 - TRI -2.00%, 1.50 pp ahead.',
    ]);
  });

  test('hostile names ({x}, $&, <b>) print as written', async () => {
    const c = compose([{ ...ALPHA, name: 'Alpha {x} Fund' }, { ...BETA, name: 'Beta $& <b> Fund' }]);
    const t = c.shown[0]!.text!.full;
    assert.equal(t, 'Alpha {x} Fund lag the same benchmark that Beta $& <b> Fund beat. Alpha {x} Fund 3Y: 8.00% against Nifty 500 - TRI 12.00%, 4.00 pp behind; Beta $& <b> Fund 3Y: 15.00% against Nifty 500 - TRI 12.00%, 3.00 pp ahead.');
    assert.equal(p7Rows(c)[0]![OBSERVATIONS_HEADERS.generated], t);
  });

  test('the guard: no word of ADVICE_WORDS in either evidence template', () => {
    for (const set of [PERF_07.templates!.RO, PERF_07.templates!.RB!]) {
      assert.equal(set.evidence, '{evidence_list}.');
      assert.doesNotMatch(set.evidence, ADVICE_WORDS);
    }
  });
});

describe('W-116 (c) a long card: sentence first on the Review Snapshot, cut only at part ends', () => {
  // 12 funds in one category: 11 weak with 55-character names, each 4.00 pp or more behind, and one strong fund
  const nameOf = (i: number) => `F${String(i + 1).padStart(2, '0')}x Large and Midcap Opportunities Fund-Regular Plan(G)`;
  const book = (n: number): F[] => [
    ...Array.from({ length: n - 1 }, (_x, i) => ({ key: `w${i}`, name: nameOf(i), r3y: 8 - i * 0.01, pct: 3 - i * 0.05 })),
    { key: 's', name: 'Strong Flexi Cap Fund-Regular Plan(G)', r3y: 15, pct: 0.5 },
  ];
  for (const [mode, n] of [['RO', 12], ['RB', 12], ['RO', 24]] as const) {
    test(`${mode}, ${n} funds: C-07 keeps the sentence whole (cut only at the part end); C-13 and the sheet build`, async () => {
      const c = compose(book(n), mode);
      const [card] = cardsOf(c);
      const sent = card!.parts.find((p) => p.label === 'Diagnosis')!.text;
      let c07 = 'refused (RB)';
      if (mode === 'RO') {
        const s7 = await c07Of(c);
        const row = s7.rows[0]!;
        assert.ok(row.startsWith(`Diagnosis: ${sent}`), row.slice(0, 200));
        if (row !== partsText(card!)) {
          assert.equal(row, `Diagnosis: ${sent}${CONTINUED_C13}`, 'cut at the part end: the sentence whole, the evidence left to C-13');
          assert.deepEqual(s7.result.cutForms[card!.key], { kind: 'parts', count: 1 });
          c07 = 'cut at the part end';
        } else c07 = 'whole';
        if (n === 24) assert.equal(c07, 'cut at the part end');
      }
      const s13 = await c13Of(c);
      assert.ok(s13.text.includes(sent), 'C-13 prints the sentence');
      assert.ok(s13.slides >= 1);
      const [r] = p7Rows(c);
      assert.ok(String(r![OBSERVATIONS_HEADERS.generated]).length < MAX_CELL_TEXT);
      console.log(`W-116 measure ${mode} ${n}: text ${card!.text!.length} characters; C-07 ${c07}; C-13 ${s13.slides} slide(s)`);
    });
  }
});

describe('W-116 (d) the edit fingerprint covers the evidence lines; an edit naming an index prints, one with a dash of its own is set aside', () => {
  test('a benchmark 3Y that changes only the line items changes the fingerprint: an edit made before is stale', () => {
    const before = compose(HAND);
    // 12.01: Alpha 4.01 behind, Beta 2.99 ahead; Gamma (0.06 behind) and Delta (0.04 ahead) stay inside the band
    const after = compose(HAND, 'RO', 12.01);
    const [k1] = cardsOf(before);
    const [k2] = cardsOf(after);
    assert.equal(k1!.key, k2!.key);
    // the r3y and share items are the same; only the label items differ
    assert.deepEqual(before.shown[0]!.observation.evidence.filter((e) => e.unit !== 'label'), after.shown[0]!.observation.evidence.filter((e) => e.unit !== 'label'));
    assert.notEqual(k1!.fingerprint, k2!.fingerprint);
    const edit: ObservationEdit = { key: k1!.key, scopeKey: 'family', ruleId: 'PERF-07', fingerprint: k1!.fingerprint, textGenerated: k1!.text!, text: 'Alpha Fund trails.', editedAt: '2026-12-10T10:00:00Z' };
    assert.equal(cardsOf(after, { [k1!.key]: edit })[0]!.edit!.stale, true);
  });

  test('an edit that names "Nifty 500 - TRI" prints as typed; one with a hyphen as a dash is set aside and the generated text prints', async () => {
    const c = compose(HAND);
    const [card] = cardsOf(c);
    const edit: ObservationEdit = { key: card!.key, scopeKey: 'family', ruleId: 'PERF-07', fingerprint: card!.fingerprint, textGenerated: card!.text!, text: `${card!.text!} It stays - for now.`, editedAt: '2026-12-10T10:00:00Z' };
    const typed: ObservationEdit = { ...edit, text: `${card!.text!} It stays for now.` };
    const [kept] = cardsOf(c, { [card!.key]: typed });
    assert.deepEqual(kept!.edit!.lint, []);
    assert.deepEqual(deckTextOf(kept!), { text: typed.text, edited: true, setAside: null });
    const [edited] = cardsOf(c, { [card!.key]: edit });
    assert.deepEqual(edited!.edit!.lint.map((l) => l.split(':')[0]), ['hyphen used as a dash']);
    assert.deepEqual(deckTextOf(edited!), { text: card!.text!, edited: false, setAside: 'lint' });
    const s13 = await c13Of(c, { [card!.key]: edit });
    // W-115a1 re-pin (D106 R1; D119 (4)): the set-aside sentence names no rule and says the text is not ready to print
    assert.ok(s13.text.includes('1 analyst edit was set aside: its text is not ready to print; the generated text is printed.'), s13.text);
    assert.ok(s13.text.includes(`${SENT_RO} ${EV}`));
  });
});
