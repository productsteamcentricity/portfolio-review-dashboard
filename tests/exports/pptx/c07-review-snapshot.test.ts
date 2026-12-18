// covers: E-121 U-60 U-61
// C-07 Review snapshot, Review Only (A35, plan M5). Known answers by hand on a synthetic run (obs-sample.ts) and the
// synthetic overview view-model (sample-vm.ts): 5 positives give 4 "working" cards (the composition's first four); 7
// observations needing attention, overlap with no fired rule and fund quality fired only as "watch" give 6 rows: the first
// four attention rows, the overlap status row and the fund-quality card, and "3 further" counted on the slide; a stale edit
// prints the generated parts with its note; the facts strip prints the overview's own figures and dashes with reasons.
// W-66b: each card's data quality on the slide (B2); the set-aside count (B3); family rows lead with "not evaluated" and name
// the rules not built (B5); the 5th positive counted, a positive family card printed once (B6); no Observations slide said
// (F2); a 2,520-character edit on the only concentration row is cut, not refused (C-F1).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C07_IN_NOTES, CONTINUED_NOT_IN_DECK, C07_NO_VERDICT, C07_NOT_SHOWN, c07Facts, CONTINUED_C13, furtherSentence, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { NO_C13_DECK } from '../../../app/src/exports/pptx/deck-reasons.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { lintText, type TextRun } from '../../../app/src/exports/pptx/text-lint.ts';
import { standardVM } from './sample-vm.ts';
import { composed, composition, editOf, vmOf, type Spec } from './obs-sample.ts';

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

const facts = () => c07Facts({ overview: standardVM(), scope: 'family' });
const draw = (c: ReturnType<typeof composition>, vm: ReturnType<typeof vmOf>, extra: object = {}) =>
  deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: facts(), rules: RULES, ...extra }, opts));
const rowsOf = (s: { shapes: { name: string; text: string }[] }) => s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);

describe('C-07 Review snapshot (Review Only)', () => {
  test('D227: the banner prints the first sentence that fits, else the shorter one, else the "no verdict" line', async () => {
    const { c, vm } = run();
    const banner = async (headlines: (string | null)[]) => (await draw(c, vm, { headlines })).inv.slides[0]!.shapes.find((o) => o.name === 'C-07 verdict text')!.text;
    const short = 'The portfolio reflects a balanced risk profile, with 50.00% equity, 50.00% debt.';
    const long = `${short} ${'Market-cap mix and more words to fill the line. '.repeat(12)}`.trim();
    assert.equal(await banner([short, 'x']), `INSIGHT  ${short}`);
    assert.equal(await banner([long, short]), `INSIGHT  ${short}`);
    assert.equal(await banner([null, null]), `OUR VIEW  ${C07_NO_VERDICT}`);
  });

  test('4 working cards (the 5th counted), 6 rows covering the families, 3 further counted, the stale edit set aside, data quality on each card', async () => {
    const { c, vm } = run();
    const overview = standardVM();
    const { inv, result } = await draw(c, vm);
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    const keyOf = (k: number) => vm.groups.flatMap((g) => g.items).find((x) => x.id === c.shown[k]!.observation.id)!.key;
    assert.deepEqual(result.working, [0, 1, 2, 3].map(keyOf));
    assert.deepEqual(result.attention, [keyOf(5), keyOf(6), keyOf(7), keyOf(8), 'status:overlap', keyOf(12)]);
    assert.deepEqual(result.covered, ['concentration', 'overlap', 'fund-quality']);
    const on = onSlide(s);
    assert.ok(on.startsWith('Family. Portfolio as on 30 Sep 2026.'), on);
    // W-115d1a re-pin (D150 (M4), D151 (3); ticket check 27 amendment 3): one voice, no reason, the where-sentence by card key
    assert.ok(on.includes('3 further findings needing attention are not on this slide. They are on the Observations slide.'), on);
    assert.ok(on.includes('1 further positive finding is not on this slide. It is on the Observations slide.'), on);
    // W-115a1 re-pin (D106 R1; D102): no rule id and no mark in the set-aside sentence
    assert.ok(on.includes('1 analyst edit was set aside: evidence changed; the generated text is printed.'), on);
    assert.ok(!on.includes('(CON-01)'), on);
    const rows = rowsOf(s);
    assert.equal(rows.length, 6);
    assert.ok(rows[0]!.startsWith('Diagnosis: ') && rows[0]!.includes(c.shown[5]!.text!.full), rows[0]);
    // W-115a1 re-pin (D103 E6): an OK card prints no data-quality line on the deck
    assert.ok(!rows[0]!.includes('Data quality'), rows[0]);
    assert.ok(!rows.join(' ').includes('since changed'), 'the stale edit is not printed');
    // B5: DIV-03 (the overlap family's only built rule) not evaluated: the row leads with it; DIV-04, DIV-05 counted as not built.
    // W-115a1 re-pin (D102, D103, D109): no missing input on the allow-list, so the fallback; no rule id
    assert.equal(rows[4], 'Overlap: could not be assessed on the data supplied. Some tests of this kind are not yet part of this review.');
    assert.equal(s.shapes.find((o) => o.name === 'C-07 verdict text')!.text, `OUR VIEW  ${C07_NO_VERDICT}`);
    // B1: F1 to F3 and F4 the overview's own strings; the facts no view-model gives say "not shown on this slide".
    const kpi = (id: string) => overview.kpis.find((k) => k.id === id)!.figure.display;
    assert.equal(result.facts[0]!.text, kpi('cmv').text + (kpi('cmv').marker ?? ''));
    assert.equal(result.facts[2]!.text, kpi('gain').text + (kpi('gain').marker ?? ''));
    const assets = overview.allocation.rows.filter((r) => r.kind === 'asset').map((r) => `${r.label} ${r.pct.display.text}${r.pct.display.marker ?? ''}`).join(', ');
    // The five asset lines take more than the tile's two lines: the tile points to the notes, which carry them.
    assert.equal(s.shapes.find((o) => o.name === 'C-07 F4 value')!.text, C07_IN_NOTES);
    assert.ok(on.includes(`Asset allocation (share of value): ${assets}.`), on);
    assert.ok(on.includes(`A dash marks a fact ${C07_NOT_SHOWN}: Performance against benchmark, Risk-adjusted metrics, Fund quality.`), on);
    assert.ok(on.includes('A dash marks a fact left blank, this portfolio has no equity looked through: Market-cap exposure, Sector exposure.'), on);
    assert.ok(!/not computed/.test(on));
    const abs = overview.kpis.find((k) => k.id === 'absReturn')!;
    assert.ok(on.includes(`${abs.label}: ${abs.figure.display.text}`), on);
    assertContentArea(s);
    assertLint(s);
    assert.ok(s.xml.includes(MARKER));
  });

  test('B2: a STALE DATA card prints its status and notes in its row', async () => {
    const c = composition([{ ruleId: 'CON-01', status: 'STALE DATA', notes: ['input funds is stale, as on 2026-06-30'] }]);
    const { inv } = await draw(c, vmOf(c));
    // W-115a1 re-pin (D103 E6; D119 (5)): no status in capitals, no framework note; "funds" is not an input key of CON-01, so
    // the framework's stale note cannot be rebuilt and no date is given
    const row = rowsOf(inv.slides[0]!)[0]!;
    assert.ok(row.includes('Data quality: some of the data is out of date.'), row);
    assert.ok(!/STALE DATA|input funds|2026-06-30/.test(row), row);
    // the framework's own note for CON-01's input "houses": the date in the house format, never ISO (D103)
    const c2 = composition([{ ruleId: 'CON-01', status: 'STALE DATA', notes: ['input houses is stale, as on 2026-06-30'] }]);
    const row2 = rowsOf((await draw(c2, vmOf(c2))).inv.slides[0]!)[0]!;
    assert.ok(row2.includes('Data quality: stale data, as on 30 Jun 2026.'), row2);
    assert.ok(!row2.includes('2026-06-30'), row2);
  });

  test('B5: every built rule evaluated and silent: "no rule of this family fired", with the rules evaluated and not built', async () => {
    const c = composition([{ ruleId: 'CON-01' }], { notFired: [{ kind: 'silent', ruleId: 'DIV-03', reason: 'silent: trigger not met' }] as never });
    const { inv } = await draw(c, vmOf(c));
    const rows = rowsOf(inv.slides[0]!);
    // W-104a: the owner's ruling 24 of 10 Dec 2026, "Remove them now (Recommended)": no working mark on the slide
    // W-107a-fix (decision D76 of the Moderator under the owner's delegation of 10 Dec 2026, revising D67): pin moved: a
    // family with no neutral line ends at "(evaluated: ...)." and keeps "Not built"; "its neutral fact line is not built yet" goes
    // W-115a1 re-pin (D109; ticket check 19 amendment 6, WFM-3 with D103's E9 words): no "(evaluated: <ids>)", the count tail
    assert.ok(rows.includes('Overlap: no finding on the data supplied. Some tests of this kind are not yet part of this review.'), rows.join(' | '));
  });

  test('B6: a positive card of a family rule is printed once, under "What is working"; the family row points to it', async () => {
    const c = composition([{ ruleId: 'CON-05', severity: 'positive', subject: 'x' }, { ruleId: 'PERF-06', driver: 'return' }]);
    const vm = vmOf(c);
    const { inv, result } = await draw(c, vm);
    const s = inv.slides[0]!;
    const all = s.shapes.map((o) => o.text).join(' | ');
    assert.equal(all.split(c.shown[0]!.text!.full).length - 1, 1, 'printed once');
    // W-115a1 re-pin (D109; ticket check 19 amendment 6): the pointer row without the rule id
    assert.ok(rowsOf(s).includes('Concentration: 1 finding; it is under "What is working".'), rowsOf(s).join(' | '));
    assert.equal(result.working.length, 1);
  });

  test('F2: a deck with no Observations slide says so on C-07', async () => {
    const c = composition([{ ruleId: 'CON-01' }]);
    // W-115d1b re-pin (ticket check 27 amendment 1): the line is given whole (screen-deck.ts chooses it by branch); never the
    // picker's words
    const { inv } = await draw(c, vmOf(c), { noObservations: NO_C13_DECK });
    assert.ok(onSlide(inv.slides[0]!).includes('This deck has no Observations slide.'));
  });

  test('C-F1: a 5,000-character edit on the only concentration row is cut at a sentence end and continues on C-13; no refusal', async () => {
    const c = composition([{ ruleId: 'CON-01' }, { ruleId: 'PERF-06', driver: 'return' }]);
    const long = Array.from({ length: 90 }, (_x, k) => `Sentence ${String(k + 1).padStart(2, '0')} of a long analyst edit, kept as typed here.`).join(' ');
    assert.ok(long.length >= 5000, `${long.length}`);
    const vm = vmOf(c, [editOf(c, 0, long)]);
    const { inv, result } = await draw(c, vm);
    const key = vm.groups.flatMap((g) => g.items)[0]!.key;
    assert.deepEqual(result.cut, [key]);
    const row = rowsOf(inv.slides[0]!)[0]!;
    assert.ok(row.includes(`kept as typed here.${CONTINUED_C13}`), row.slice(-200));
    assert.ok(row.startsWith('Sentence 01'));
    assertContentArea(inv.slides[0]!);
  });

  test('a client scope without a holdings sheet and an adviser: the totals are dashes with true reasons; RB refused', async () => {
    const { c, vm } = run();
    const adv = c07Facts({ overview: standardVM(), scope: 'advisor' });
    assert.ok(adv.facts.slice(0, 3).every((f) => f.display === null && f.why === 'an adviser\'s totals are not shown on this slide'));
    // W-115a1 re-pin (D106: "drawn for the family only", no "this build")
    assert.equal(adv.facts[3]!.why, 'the asset allocation is drawn for the family only');
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: adv, rules: RULES }, opts));
    assert.ok(onSlide(inv.slides[0]!).includes('an adviser\'s totals are not shown on this slide'));
    assert.throws(() => renderC07({} as never, { vm, composition: { ...c, mode: 'RB' }, facts: adv, rules: RULES }, opts), /With Rebalancing variant is not built/);
  });

  test('W-66c N1: a gate-failed CON-04 is named as fired, with the gate reason; never "no rule of this family fired"', async () => {
    const gate = 'gate failed: the diagnosis part needs the fill stock, which is not available';
    const con04 = { ...composed({ ruleId: 'CON-04', subject: 'stock0' }, 9), text: null, suppressedReason: gate };
    const c = composition([{ ruleId: 'PERF-06', driver: 'return' }], {
      suppressed: [con04],
      notFired: [{ kind: 'silent', ruleId: 'CON-01', reason: 'silent: trigger not met' }, { kind: 'silent', ruleId: 'CON-02', reason: 'silent: trigger not met' }, { kind: 'silent', ruleId: 'CON-06', reason: 'silent: trigger not met' }] as never,
    });
    const { inv } = await draw(c, vmOf(c));
    const row = rowsOf(inv.slides[0]!).find((r) => r.startsWith('Concentration'))!;
    // W-115a1 re-pin (D37 as revised by D109; ticket check 19 amendments 5, 6): no rule id, no composer reason, no pointer
    assert.equal(row, 'Concentration: 1 finding; its text is not in this deck.');
    assert.ok(!/no rule of this family fired/.test(row));
  });

  test('W-66c N2: without C-13 in the deck, a cut text and the positives line point to section 3 of the review, not to a slide', async () => {
    const c = composition([...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `POS-0${k + 1}`, severity: 'positive' })), { ruleId: 'CON-01' }, { ruleId: 'PERF-06', driver: 'return' }]);
    const long = Array.from({ length: 90 }, (_x, k) => `Sentence ${k + 1} of a long analyst edit, kept as typed here.`).join(' ');
    const vm = vmOf(c, [editOf(c, 5, long)]);
    const { inv, result } = await draw(c, vm, { observationsInDeck: false, noObservations: NO_C13_DECK });
    assert.equal(result.cut.length, 1);
    const s = inv.slides[0]!;
    assert.ok(rowsOf(s)[0]!.includes(`here.${CONTINUED_NOT_IN_DECK}`), rowsOf(s)[0]!.slice(-200));
    const on = onSlide(s);
    assert.ok(!/Observations slide\)|on the Observations slide/.test(rowsOf(s).join(' ') + on.replace('This deck has no Observations slide', '')), on);
    // W-115d1a re-pin (amendment 3): no Observations slide in the deck, so "not in this deck"
    assert.ok(on.includes('1 further positive finding is not on this slide. Its text is not in this deck.'), on);
    assert.ok(on.includes('This deck has no Observations slide.') && !/section \d/.test(on), on); // W-115d1b re-pin (amendment 1)
  });

  test('W-66c C-H: three family cards with 1,500-character edits are all cut to fit; the deck is not refused', async () => {
    const c = composition([{ ruleId: 'CON-01' }, { ruleId: 'DIV-03' }, { ruleId: 'PERF-06', driver: 'return' }]);
    const long = (r: string) => Array.from({ length: 30 }, (_x, k) => `Sentence ${k + 1} of the ${r} edit, typed at length here.`).join(' ');
    const vm = vmOf(c, [0, 1, 2].map((k) => editOf(c, k, long(c.shown[k]!.observation.ruleId))));
    assert.ok(long('CON-01').length >= 1500);
    const { inv, result } = await draw(c, vm);
    assert.equal(result.cut.length, 3, JSON.stringify(result.cut));
    assert.deepEqual(result.covered, ['concentration', 'overlap', 'fund-quality']);
    assertContentArea(inv.slides[0]!);
  });
});

// W-115d1a (the Moderator's decisions D150 (M4) and D151 (3) under the owner's delegation of 10 Dec 2026; he can overturn them;
// ticket items A8, A9 as amended by ticket check 27 amendment 3): the "further ..." lines in one voice, no reason, and D140's
// where-sentence chosen by card key: all on the Observations slide, none on it (left out by it), or a mix (no where-sentence).
describe('W-115d1a: the further lines of C-07 and their where-sentence', () => {
  const keysOf = (c: ReturnType<typeof composition>, vm: ReturnType<typeof vmOf>, ks: number[]) => new Set(ks.map((k) => vm.groups.flatMap((g) => g.items).find((x) => x.id === c.shown[k]!.observation.id)!.key));
  test('a mix: one of the 3 further attention cards is left out of the Observations slide: no where-sentence', async () => {
    const { c, vm } = run();
    const on = onSlide((await draw(c, vm, { c13LeftOut: keysOf(c, vm, [9]) })).inv.slides[0]!);
    assert.ok(on.includes('3 further findings needing attention are not on this slide.'), on);
    assert.ok(!/needing attention are not on this slide\. (They|Their)/.test(on), on);
    assert.ok(on.includes('1 further positive finding is not on this slide. It is on the Observations slide.'), on);
  });
  test('none on the Observations slide (all left out by it): "Their texts are not in this deck." / "Its text is not in this deck."', async () => {
    const { c, vm } = run();
    const on = onSlide((await draw(c, vm, { c13LeftOut: keysOf(c, vm, [4, 9, 10, 11]) })).inv.slides[0]!);
    assert.ok(on.includes('1 further positive finding is not on this slide. Its text is not in this deck.'), on);
    assert.ok(on.includes('3 further findings needing attention are not on this slide. Their texts are not in this deck.'), on);
    assert.ok(!/six rows at most|at most\)|section \d|observations? needing attention|further positive observation/.test(on), on);
  });
  test('the sentence forms, singular and plural (furtherSentence)', () => {
    assert.equal(furtherSentence(1, 'attention', { slide: 'Observations' }), '1 further finding needing attention is not on this slide. It is on the Observations slide.');
    assert.equal(furtherSentence(2, 'attention', 'not-in-deck'), '2 further findings needing attention are not on this slide. Their texts are not in this deck.');
    assert.equal(furtherSentence(1, 'positive', null), '1 further positive finding is not on this slide.');
    assert.equal(furtherSentence(4, 'positive', { slide: 'Observations' }), '4 further positive findings are not on this slide. They are on the Observations slide.');
  });
});
