// covers: I-34 M5b OD-1 E-121 E-86 E-132 DIV-03
// W-103: the owner's ruling of 10 Dec 2026, "Keep 2 and 3, drop 1 and 4": DIV-03's consolidating sentence and PERF-07's
// smaller-cheques sentence are dropped from Review Only; both stay for the rebalancing review. DIV-03: the RO set has no
// action part, so no Action line and no "wording awaiting the owner" for it. PERF-07: the owner's ruling of 10 Dec 2026,
// "Drop "comfortably" too (Recommended)": Review Only prints "Alpha Fund lag the same benchmark that Beta Fund beat.";
// the rebalancing review keeps the full sentence.
// Through the real composer, the section 3 view-model, the C-13 text and slide, the Observations sheet row and a C-07
// render. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, composeRun, WITHHELD_FILL, WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import type { ObservationMode } from '../../../app/src/model/observation.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { observationsVM, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { deckTextOf, renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { c07Facts, partsText, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckWords } from '../../../app/src/commentary/observations.ts'; // CR-0041: the sheet's Slide Text is in the slide's words
import { OBSERVATIONS_HEADERS, observationsSheet } from '../../../app/src/exports/xlsx/sheets/observations.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { deckOf, MARKER } from '../../exports/pptx/sheet-deck.ts';
import { standardVM } from '../../exports/pptx/sample-vm.ts';

const EV = 'Alpha Fund and Beta Fund share 41.20% of their holdings.';
const DIAG = 'Two active fees are being paid for substantially the same portfolio.';
const IMPL = 'The second fund adds little diversification.';
const DIV03_FULL = `${DIAG} ${EV} ${IMPL}`;
// W-116 (D18/D28): the sentences are unchanged; each card now carries the evidence part, PERF-06's 3Y lines of the named funds
const P7_SENT = 'Alpha Fund lag the same benchmark that Beta Fund beat.';
const P7_EV = 'Alpha Fund 3Y: 8.00% against Index X 12.00%, 4.00 pp behind; Beta Fund 3Y: 15.00% against Index X 12.00%, 3.00 pp ahead.';
const P7_RO = `${P7_SENT} ${P7_EV}`;
const P7_RB = `Alpha Fund lag the same benchmark that Beta Fund beat comfortably: the better Flexi Cap Fund managers are carrying the smaller cheques. ${P7_EV}`;
const P7_RO_TWO = 'Alpha Fund and Gamma Fund lag the same benchmark that Beta Fund beat. Alpha Fund 3Y: 8.00% against Index X 12.00%, 4.00 pp behind; Gamma Fund 3Y: 9.00% against Index X 12.00%, 3.00 pp behind; Beta Fund 3Y: 15.00% against Index X 12.00%, 3.00 pp ahead.';
const GONE = /Consolidating the pair|smaller cheques|comfortably/;

type Fund = { index: number; sourceKey: string; label: string; weightPct: number; passive?: boolean | null };
const FA: Fund = { index: 0, sourceKey: 'scheme-a', label: 'Alpha Fund', weightPct: 15, passive: false };
const FB: Fund = { index: 1, sourceKey: 'scheme-b', label: 'Beta Fund', weightPct: 10, passive: false };
const div03M = (funds: Fund[] = [FA, FB]): Record<string, Value<unknown>> => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct: 41.2, commonCompanies: 20 }]),
  'overlap.funds': figure(funds),
});
type P7Fund = { key: string; name: string; r3y: number; pct: number; bm3y?: number };
const perf07M = (funds: P7Fund[], bm = 12): Record<string, Value<unknown>> => ({
  'perf.byFund': figure(funds.map((f) => ({ key: f.key, name: f.name, category: 'Flexi Cap Fund', bench: 'Index X', r3y: f.r3y, bm3y: f.bm3y ?? bm }))),
  'quants.fundShare': figure(funds.map((f) => ({ key: f.key, pct: f.pct }))),
});
const ONE_WEAK: P7Fund[] = [{ key: 'a', name: 'Alpha Fund', r3y: 8, pct: 60 }, { key: 'b', name: 'Beta Fund', r3y: 15, pct: 40 }];
const TWO_WEAK: P7Fund[] = [
  { key: 'a', name: 'Alpha Fund', r3y: 8, pct: 50 }, { key: 'g', name: 'Gamma Fund', r3y: 9, pct: 30 }, { key: 'b', name: 'Beta Fund', r3y: 15, pct: 20 },
];

const RULE_SET: AnyRule[] = [DIV_03, PERF_07];
const compose = (metrics: Record<string, Value<unknown>>, mode: ObservationMode = 'RO') =>
  composeRun(evaluateRules(RULE_SET, { scopeKey: 'family', mode, asOf: '2026-09-30', metrics } as never), RULE_SET);
const cardsOf = (c: ReturnType<typeof compose>, edits: Record<string, ObservationEdit> = {}) =>
  observationsVM(c, edits, RULE_SET).groups.flatMap((g) => g.items);
const sheetRows = (c: ReturnType<typeof compose>, edits: Record<string, ObservationEdit> = {}) => {
  const spec = observationsSheet({ scopeLabel: 'Family', vm: observationsVM(c, edits, RULE_SET), lead: null }, { asOnText: '30 Sep 2026', label: () => '' });
  const h = spec.columns.map((x) => x.header);
  return spec.rows.filter((r) => r[h.indexOf(OBSERVATIONS_HEADERS.ruleId)]?.v !== undefined)
    .map((r) => Object.fromEntries(h.map((name, i) => [name, r[i]?.v ?? null])) as Record<string, unknown>);
};
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
async function slidesOf(c: ReturnType<typeof compose>) {
  const vm = observationsVM(c, {}, RULES);
  const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap: null, overlapWhy: 'this page carries no look-through for this scope' });
  const c07 = (await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts, rules: RULES }, opts))).inv.slides.flatMap((s) => s.shapes);
  const c13 = (await deckOf((pptx) => renderC13(pptx, vm, opts))).inv.slides.flatMap((s) => s.shapes);
  return { c07, c13, rows: c07.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text.split(String.fromCharCode(10))[0]!) };
}
const allSheetText = (c: ReturnType<typeof compose>) => sheetRows(c).flatMap((r) => Object.values(r).map((v) => String(v ?? ''))).join(' | ');

describe('W-103 DIV-03 in Review Only: no action part (the owner\'s ruling "Keep 2 and 3, drop 1 and 4")', () => {
  test('the active pair: fills carry no WITHHELD_FILL key; the passive pair\'s is exactly "diagnosis"', () => {
    const active = evaluateRules([DIV_03], { scopeKey: 'family', mode: 'RO', asOf: '2026-09-30', metrics: div03M() } as never).results[0]!;
    assert.equal(active.kind, 'fired');
    const fa = (active as { observations: Array<{ fills: Record<string, string> }> }).observations[0]!.fills;
    assert.equal(WITHHELD_FILL in fa, false);
    const passive = evaluateRules([DIV_03], { scopeKey: 'family', mode: 'RO', asOf: '2026-09-30', metrics: div03M([FA, { ...FB, passive: true }]) } as never).results[0]!;
    assert.equal((passive as { observations: Array<{ fills: Record<string, string> }> }).observations[0]!.fills[WITHHELD_FILL], 'diagnosis');
  });

  test('the active pair, RO: card parts, the C-07 row text, C-13 text, the sheet row; no withheld note anywhere', () => {
    const c = compose(div03M());
    assert.deepEqual(c.shown.map((x) => x.text?.full), [DIV03_FULL], 'text.full is byte for byte the base\'s');
    assert.deepEqual(c.shown[0]!.withheldParts ?? [], []);
    const [card] = cardsOf(c);
    assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Evidence', EV], ['Diagnosis', DIAG], ['Implication', IMPL]]);
    // W-104a: the owner's ruling 25 of 10 Dec 2026, "Figures first for DIV-03 (Recommended)": Evidence first on C-07
    assert.equal(partsText(card!), `Evidence: ${EV} Diagnosis: ${DIAG} Implication: ${IMPL}`);
    assert.deepEqual(deckTextOf(card!), { text: DIV03_FULL, edited: false, setAside: null });
    const [r] = sheetRows(c);
    assert.equal(r![OBSERVATIONS_HEADERS.generated], DIV03_FULL);
    assert.equal(r![OBSERVATIONS_HEADERS.slide], DIV03_FULL);
    assert.doesNotMatch(String(r![OBSERVATIONS_HEADERS.note] ?? ''), /withheld/);
  });

  test('the active pair: no "Consolidating", no "wording not settled", no "Action" in any C-07, C-13 or sheet text', async () => {
    const c = compose(div03M());
    const { c07, c13, rows } = await slidesOf(c);
    assert.ok(rows.includes(`Evidence: ${EV} Diagnosis: ${DIAG} Implication: ${IMPL}`), rows.join(' | '));
    for (const t of [...c07, ...c13].map((o) => o.text)) {
      assert.doesNotMatch(t, GONE, t);
      assert.ok(!t.includes(WORDING_AWAITING_OWNER), t);
      assert.ok(!t.includes('Action:'), t);
    }
    const sheet = allSheetText(c);
    assert.doesNotMatch(sheet, GONE);
    assert.ok(!sheet.includes(WORDING_AWAITING_OWNER), sheet);
  });

  test('a passive pair, RO: the diagnosis placeholder and its notes stay as before; no Action line', () => {
    const c = compose(div03M([FA, { ...FB, passive: true }]));
    assert.deepEqual(c.shown[0]!.withheldParts, ['diagnosis']);
    const [card] = cardsOf(c);
    assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Evidence', EV], ['Diagnosis', WORDING_AWAITING_OWNER], ['Implication', IMPL]]);
    assert.ok(card!.statusNotes.some((n) => n.startsWith(`Diagnosis withheld (${WORDING_AWAITING_OWNER}): Beta Fund is passive`)), card!.statusNotes.join(' | '));
    // W-104a: on C-07 the withheld part is left out, label and all (the owner's ruling 24 of 10 Dec 2026), and DIV-03 keeps
    // its Evidence first (ruling 25); the screen card above keeps the placeholder
    assert.equal(partsText(card!), `Evidence: ${EV} Implication: ${IMPL}`);
    assert.match(String(sheetRows(c)[0]![OBSERVATIONS_HEADERS.note]), /A part of DIV-03 is withheld \(wording not settled\); the other parts are printed\./);
  });

  test('RB: evidence, diagnosis, implication; its own {stronger_fund} action unfilled and dropped; nothing of the RO sentence', () => {
    const c = compose(div03M(), 'RB');
    assert.deepEqual(c.shown.map((x) => x.text?.full), [DIV03_FULL]);
    assert.equal(c.shown[0]!.text!.parts.action, undefined);
    assert.deepEqual(c.shown[0]!.withheldParts ?? [], []);
    assert.equal(DIV_03.templates!.RO.action, undefined);
    assert.equal(DIV_03.templates!.RB!.action, 'Consolidating into {stronger_fund} keeps the exposure with one fee.');
  });
});

describe('W-103 PERF-07 in Review Only: "comfortably" and the smaller-cheques clause dropped (the owner\'s ruling "Drop "comfortably" too")', () => {
  test('one weak fund: RO After text, RB Before text, on the card, C-13 and the sheet', () => {
    const ro = compose(perf07M(ONE_WEAK));
    assert.deepEqual(ro.shown.map((x) => x.text?.full), [P7_RO]);
    const [card] = cardsOf(ro);
    // W-116: the card gains its Evidence part (section 3's order, Evidence first); C-07 prints the sentence first
    assert.deepEqual(card!.parts.map((p) => [p.label, p.text]), [['Evidence', P7_EV], ['Diagnosis', P7_SENT]]);
    assert.equal(partsText(card!), `Diagnosis: ${P7_SENT} Evidence: ${P7_EV}`);
    assert.deepEqual(deckTextOf(card!), { text: P7_RO, edited: false, setAside: null });
    assert.equal(sheetRows(ro)[0]![OBSERVATIONS_HEADERS.slide], deckWords(P7_RO));
    const rb = compose(perf07M(ONE_WEAK), 'RB');
    assert.deepEqual(rb.shown.map((x) => x.text?.full), [P7_RB]);
    assert.ok(P7_RB.includes('comfortably') && P7_RB.includes('smaller cheques'));
    assert.equal(sheetRows(rb)[0]![OBSERVATIONS_HEADERS.slide], deckWords(P7_RB));
  });

  test('two weak funds: RO "Alpha Fund and Gamma Fund lag ... that Beta Fund beat."', () => {
    assert.deepEqual(compose(perf07M(TWO_WEAK)).shown.map((x) => x.text?.full), [P7_RO_TWO]);
  });

  test('no "comfortably" and no "smaller cheques" in any C-07, C-13 or sheet text of a RO build', async () => {
    for (const funds of [ONE_WEAK, TWO_WEAK]) {
      const c = compose(perf07M(funds));
      const { c07, c13 } = await slidesOf(c);
      for (const t of [...c07, ...c13].map((o) => o.text)) assert.doesNotMatch(t, GONE, t);
      assert.ok([...c07, ...c13].some((o) => o.text.includes(' beat. ')), 'the remaining sentence prints (W-116: its evidence follows)');
      assert.doesNotMatch(allSheetText(c), GONE);
    }
  });

  // W-116 (D29, the Moderator's decision of 10 Dec 2026, a rule threshold): 0.01 pp ahead is inside PERF-06's band, so Beta
  // is not named and no strong fund remains: withheld in both sets (before W-116 both printed). 0.10 pp ahead is outside it.
  test('a strong fund 0.01 pp above the benchmark: inside the band, withheld in RO and RB; 0.10 pp above: prints in both', () => {
    const m = perf07M([{ key: 'a', name: 'Alpha Fund', r3y: 8, pct: 60 }, { key: 'b', name: 'Beta Fund', r3y: 12.01, pct: 40 }]);
    assert.deepEqual(compose(m).shown.map((x) => x.text?.full), []);
    assert.deepEqual(compose(m, 'RB').shown.map((x) => x.text?.full), []);
    const m10 = perf07M([{ key: 'a', name: 'Alpha Fund', r3y: 8, pct: 60 }, { key: 'b', name: 'Beta Fund', r3y: 12.1, pct: 40 }]);
    const ev10 = 'Alpha Fund 3Y: 8.00% against Index X 12.00%, 4.00 pp behind; Beta Fund 3Y: 12.10% against Index X 12.00%, 0.10 pp ahead.';
    assert.deepEqual(compose(m10).shown.map((x) => x.text?.full), [`${P7_SENT} ${ev10}`]);
    assert.deepEqual(compose(m10, 'RB').shown.map((x) => x.text?.full), [P7_RB.replace(P7_EV, ev10)]);
  });

  test('the gate failed (the strong fund not above the benchmark): withheld as before, not shown', () => {
    const c = compose(perf07M([{ key: 'a', name: 'Alpha Fund', r3y: 8, pct: 60 }, { key: 'b', name: 'Beta Fund', r3y: 12, pct: 40, bm3y: 12 }], 4));
    assert.equal(c.shown.length, 0);
    assert.equal(c.suppressed[0]!.observation.ruleId, 'PERF-07');
  });

  test('an analyst edit holding "smaller cheques" prints as typed', () => {
    const c = compose(perf07M(ONE_WEAK));
    const [card] = cardsOf(c);
    const typed = `${P7_RO} The smaller cheques sit with the better managers.`;
    const edit: ObservationEdit = { key: card!.key, scopeKey: 'family', ruleId: 'PERF-07', fingerprint: card!.fingerprint, textGenerated: P7_RO, text: typed, editedAt: '2026-12-10T10:00:00Z' };
    assert.ok(typed.includes(P7_EV), 'W-116: the prefill holds the evidence part');
    const [edited] = cardsOf(c, { [card!.key]: edit });
    assert.deepEqual(deckTextOf(edited!), { text: typed, edited: true, setAside: null });
  });
});

describe('W-103 guard words', () => {
  test('no DIV-03 or PERF-07 template matches the no-advice guard; versions not bumped', () => {
    for (const r of [DIV_03, PERF_07]) {
      for (const set of Object.values(r.templates ?? {})) {
        for (const t of Object.values(set ?? {})) if (typeof t === 'string') assert.doesNotMatch(t, ADVICE_WORDS, `${r.id}: ${t}`);
      }
    }
    assert.deepEqual([DIV_03.version, PERF_07.version], [1, 1]);
    assert.equal(PERF_07.templates!.RO.diagnosis, '{weak_list} lag the same benchmark that {strong_list} beat.');
    assert.equal(PERF_07.templates!.RB!.diagnosis, '{weak_list} lag the same benchmark that {strong_list} beat comfortably: the better {category} managers are carrying the smaller cheques.');
    // W-116 (D18/D28): PERF-06's own evidence template, in both sets (the loop above checks the guard words on it)
    assert.deepEqual([PERF_07.templates!.RO.evidence, PERF_07.templates!.RB!.evidence], ['{evidence_list}.', '{evidence_list}.']);
  });
});
