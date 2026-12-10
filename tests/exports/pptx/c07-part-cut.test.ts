// covers: I-34 M5b E-132 U-61 DIV-03
// W-104a: slide C-07 never ends an attention row inside a sentence. A row too long for the slide is cut at a part end (a
// generated row: whole labelled parts in C-07's order; an analyst-edited row: whole sentences), keeps at least its first part
// (its floor) while the other rows give way, and only at the last upload level, when even the floors do not fit, becomes its
// finding's name with the continuation note, one row at a time, the largest floor first (the Moderator's defaults: ticket
// parts A to C, TC-7 amendments 1 to 5, TC-8 amendments 5 and 6). The owner's rulings of 10 Dec 2026: 24, "Remove them now
// (Recommended)" (no working mark in the notes the rows end with; a withheld part left out of the row) and 25, "Figures first
// for DIV-03 (Recommended)" (DIV-03 alone prints its Evidence first). Through the real PERF-06 and DIV-03 rules, composer,
// view-model and C-07 renderer. Fund names are synthetic, 55 characters long; the benchmark name 51.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, WORDING_AWAITING_OWNER, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { c07Facts, CONTINUED_C13, CONTINUED_NOT_IN_DECK, renderC07, type C07Facts } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cardName, renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { uploadPageDetails } from '../../../app/src/exports/upload-marks.ts';
import { LT_UPLOAD_CELL_NO_DATE } from '../../../app/src/views/lookthrough.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';
import { composed, composition as sampleComposition } from './obs-sample.ts';

const NL = String.fromCharCode(10);
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
/** 55 characters each: "F01x Large and Midcap Opportunities Fund-Regular Plan(G)". */
const nameOf = (i: number) => `F${String(i + 1).padStart(2, '0')}x Large and Midcap Opportunities Fund-Regular Plan(G)`;
type Reading = '1Y+3Y+5Y' | '1Y+3Y';
const fundOf = (i: number, set: Reading = '1Y+3Y+5Y', name = nameOf(i)) => ({
  key: `${set}-${i}`, name, category: 'Large & Mid Cap Fund', bench: BENCH,
  r1y: 8 - i * 0.01, bm1y: 9.25, r3y: 12 - i * 0.01, bm3y: 13.5, r5y: set === '1Y+3Y+5Y' ? 14 - i * 0.01 : 16 + i * 0.01, bm5y: 15.75,
});
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const pair = (a = PAPA, b = QUEBEC, passiveB = false) => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct: 41.2, commonCompanies: 20 }]),
  'overlap.funds': figure([{ index: 0, sourceKey: 'scheme-a', label: a, weightPct: 15, passive: false }, { index: 1, sourceKey: 'scheme-b', label: b, weightPct: 10, passive: passiveB }]),
});
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
const sentenceEnd = /[.!?]$/;

type Book = { funds?: ReturnType<typeof fundOf>[]; div?: ReturnType<typeof pair> | null };
function composeBook(b: Book): { c: Composition; rules: AnyRule[] } {
  const rules: AnyRule[] = [...(b.funds ? [PERF_06] : []), ...(b.div ? [DIV_03] : [])];
  const metrics = { ...(b.funds ? { 'perf.byFund.vsBenchmark': val(b.funds) } : {}), ...(b.div ?? {}) };
  return { c: composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), rules };
}

async function slide(c: Composition, rules: AnyRule[], edits: Record<string, ObservationEdit> = {}, facts: C07Facts = c07Facts({ overview: standardVM(), scope: 'family' })) {
  const vm = observationsVM(c, edits, rules);
  const cards = vm.groups.flatMap((g) => g.items);
  const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts, rules: RULES }, opts));
  const s = inv.slides[0]!;
  const rows = s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text.split(NL)[0]!);
  const notes = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ');
  return { vm, cards, rows, result, s, notes };
}

const perfCard = (cards: ObservationCard[]) => cards.find((k) => k.ruleId === 'PERF-06')!;
const divCard = (cards: ObservationCard[]) => cards.find((k) => k.ruleId === 'DIV-03')!;
const part = (k: ObservationCard, label: string) => k.parts.find((p) => p.label === label)!.text;
const DIV_EV = `Evidence: ${PAPA} and ${QUEBEC} share 41.20% of their holdings.`;
const DIV_ROW = `${DIV_EV} Diagnosis: Two active fees are being paid for substantially the same portfolio. Implication: The second fund adds little diversification.`;

/** The no-fragment check on every card row of a slide: whole, or whole parts ending a sentence then the note, or the name row. */
function assertNoFragment(x: Awaited<ReturnType<typeof slide>>): void {
  const keys = x.result.attention;
  keys.forEach((key, i) => {
    if (key.startsWith('status:')) return;
    const row = x.rows[i]!;
    const form = x.result.cutForms[key];
    const card = x.vm.groups.flatMap((g) => g.items).find((k) => k.key === key)!;
    if (form === undefined) { assert.ok(sentenceEnd.test(row), `whole row ends a sentence: ${row.slice(-120)}`); return; }
    assert.ok(row.endsWith(CONTINUED_C13), row.slice(-120));
    if (form.kind === 'name') assert.equal(row, `${cardName(card)}${CONTINUED_C13}`);
    else assert.ok(sentenceEnd.test(row.slice(0, -CONTINUED_C13.length)), `a cut row ends a sentence before the note: ${row.slice(-160)}`);
    assert.doesNotMatch(row, /switch \(continued|warrant a \(continued|, \(continued/, row.slice(-160));
  });
}

describe('W-104a: C-07 cuts a long row at a part end, never inside a sentence', () => {
  test('8 funds (the whole-sentence case of today): the Diagnosis whole, the Evidence cut, the note without the working mark', async () => {
    const { c, rules } = composeBook({ funds: Array.from({ length: 8 }, (_x, i) => fundOf(i)) });
    const x = await slide(c, rules);
    const k = perfCard(x.cards);
    assert.deepEqual(x.result.cutForms, { [k.key]: { kind: 'parts', count: 1 } });
    assert.deepEqual(x.result.cut, [k.key]);
    assert.equal(x.rows[0], `Diagnosis: ${part(k, 'Diagnosis')}${CONTINUED_C13}`);
    assert.equal(CONTINUED_C13, ' (continued on the Observations slide)');
    assertNoFragment(x);
    assertContentArea(x.s);
  });

  for (const div of [false, true]) {
    test(`28 funds on all three readings${div ? ', with a DIV-03 pair on the slide (the reviewer\'s case)' : ' alone'}: the ruled sentence prints whole, then the note`, async () => {
      const { c, rules } = composeBook({ funds: Array.from({ length: 28 }, (_x, i) => fundOf(i)), div: div ? pair() : null });
      const x = await slide(c, rules);
      const k = perfCard(x.cards);
      const dia = part(k, 'Diagnosis');
      assert.ok(dia.endsWith('lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than continued monitoring.'), dia.slice(-200));
      assert.equal(x.rows[0], `Diagnosis: ${dia}${CONTINUED_C13}`);
      assert.ok(x.rows[0]!.endsWith(`continued monitoring.${CONTINUED_C13}`));
      if (div) assert.equal(x.rows.find((r) => r.startsWith('Evidence: ')), DIV_ROW, 'the DIV-03 row prints whole, figures first (ruling 25)');
      assertNoFragment(x);
      assertContentArea(x.s);
    });
    test(`60 funds${div ? ', with a DIV-03 pair' : ' alone'}: the row is the finding's name and the note (the last resort), never a fragment`, async () => {
      const { c, rules } = composeBook({ funds: Array.from({ length: 60 }, (_x, i) => fundOf(i)), div: div ? pair() : null });
      const x = await slide(c, rules);
      const k = perfCard(x.cards);
      assert.equal(x.rows[0], `PERF-06 (behind on 1Y+3Y+5Y)${CONTINUED_C13}`);
      assert.equal(x.rows[0], `${cardName(k)}${CONTINUED_C13}`);
      assert.deepEqual(x.result.cutForms[k.key], { kind: 'name' });
      if (div) assert.equal(x.rows.find((r) => r.startsWith('Evidence: ')), DIV_ROW);
      assertNoFragment(x);
      assertContentArea(x.s);
    });
  }

  test('36 funds with a DIV-03 pair: both rows are cut at part ends; DIV-03 keeps its names and figure (Evidence alone), PERF-06 its ruled sentence', async () => {
    const { c, rules } = composeBook({ funds: Array.from({ length: 36 }, (_x, i) => fundOf(i)), div: pair() });
    const x = await slide(c, rules);
    const d = divCard(x.cards);
    assert.deepEqual(x.result.cutForms[d.key], { kind: 'parts', count: 1 });
    assert.equal(x.rows.find((r) => r.startsWith('Evidence: ')), `${DIV_EV}${CONTINUED_C13}`, 'incomplete, not false: no sentence of DIV-03 on the slide');
    assert.ok(x.rows[0]!.endsWith(`continued monitoring.${CONTINUED_C13}`), x.rows[0]!.slice(-160));
    assertNoFragment(x);
    assertContentArea(x.s);
  });

  test('a DIV-03 pair with very long fund names: Evidence alone, then the name row; the data-quality line still names both funds', async () => {
    const long = (s: string) => `${s} ${'Very Long Synthetic Fund Name Segment '.repeat(18).trim()} Fund-Reg(G)`;
    const forms: string[] = [];
    for (const n of [0, 30, 45]) {
      const { c, rules } = composeBook({ funds: n ? Array.from({ length: n }, (_x, i) => fundOf(i)) : undefined, div: pair(long('Papa'), long('Quebec')) });
      const x = await slide(c, rules);
      const d = divCard(x.cards);
      const f = x.result.cutForms[d.key];
      forms.push(f === undefined ? 'whole' : f.kind === 'parts' ? `parts ${f.count}` : 'name');
      const row = x.rows[x.result.attention.indexOf(d.key)]!;
      if (f?.kind === 'name') assert.equal(row, `${cardName(d)}${CONTINUED_C13}`);
      if (f?.kind === 'parts') assert.equal(row, `Evidence: ${long('Papa')} and ${long('Quebec')} share 41.20% of their holdings.${CONTINUED_C13}`);
      // the data-quality line under the row still names both funds and their weights (div-03.ts card notes)
      const box = x.s.shapes.find((o) => o.name === `C-07 attention ${x.result.attention.indexOf(d.key) + 1}`)!.text;
      assert.ok(box.includes(`Fund weights: ${long('Papa')} 15.00%, ${long('Quebec')} 10.00%`), box.slice(-300));
      assertNoFragment(x);
      assertContentArea(x.s);
    }
    assert.ok(forms.includes('name') || forms.includes('parts 1'), forms.join(', '));
  });

  test('two long rows of two families (TC-7 amendment 3): when the floors do not fit, the larger floor becomes the name row first, one at a time', async () => {
    const long = (s: string) => `${s} ${'Very Long Synthetic Fund Name Segment '.repeat(5).trim()} Fund-Reg(G)`;
    const { c, rules } = composeBook({ funds: Array.from({ length: 40 }, (_x, i) => fundOf(i)), div: pair(long('Papa'), long('Quebec')) });
    const x = await slide(c, rules);
    const k = perfCard(x.cards);
    const d = divCard(x.cards);
    assert.deepEqual(x.result.cutForms[k.key], { kind: 'name' }, 'PERF-06 has the larger floor');
    assert.notDeepEqual(x.result.cutForms[d.key], { kind: 'name' }, 'one at a time: DIV-03 keeps at least its Evidence');
    assert.ok(x.rows[x.result.attention.indexOf(d.key)]!.startsWith(`Evidence: ${long('Papa')} and ${long('Quebec')} share 41.20%`));
    assertNoFragment(x);
    assertContentArea(x.s);
  });

  test('two PERF-06 cards of 28 funds (1Y+3Y and 1Y+3Y+5Y): the lower row of the family gives way first, the other prints its sentence whole', async () => {
    const funds = [...Array.from({ length: 28 }, (_x, i) => fundOf(i)), ...Array.from({ length: 28 }, (_x, i) => fundOf(i + 28, '1Y+3Y'))];
    const { c, rules } = composeBook({ funds });
    const x = await slide(c, rules);
    const perf = x.cards.filter((k) => k.ruleId === 'PERF-06');
    assert.equal(perf.length, 2);
    assert.equal(x.result.attention.filter((key) => perf.some((k) => k.key === key)).length, 1);
    assert.ok(x.notes.includes('1 further observation needing attention is not on this slide'), x.notes);
    assert.ok(x.rows[0]!.endsWith(`continued monitoring.${CONTINUED_C13}`), x.rows[0]!.slice(-160));
    assertNoFragment(x);
  });

  test('an edited row holding the 28-fund ruled sentence and more: cut at a sentence end, never inside the ruled sentence', async () => {
    const { c, rules } = composeBook({ funds: Array.from({ length: 28 }, (_x, i) => fundOf(i)) });
    const k = perfCard(observationsVM(c, {}, rules).groups.flatMap((g) => g.items));
    const dia = part(k, 'Diagnosis');
    const text = [dia, ...Array.from({ length: 40 }, (_x, j) => `Analyst note ${j + 1} on these funds, typed at length here.`)].join(' ');
    const edit: ObservationEdit = { key: k.key, scopeKey: 'family', ruleId: k.ruleId, fingerprint: k.fingerprint, textGenerated: k.text!, text, editedAt: '2026-12-10T10:00:00Z' };
    const x = await slide(c, rules, { [k.key]: edit });
    assert.ok(x.rows[0]!.startsWith(dia), x.rows[0]!.slice(0, 120));
    assert.equal(x.result.cutForms[k.key]?.kind, 'parts');
    assert.ok(x.rows[0]!.endsWith(`.${CONTINUED_C13}`), x.rows[0]!.slice(-160));
    assertNoFragment(x);
    // 60 funds: the edit's first sentence alone is taller than the column: the name row, never a word cut
    const big = composeBook({ funds: Array.from({ length: 60 }, (_x, i) => fundOf(i)) });
    const k60 = perfCard(observationsVM(big.c, {}, big.rules).groups.flatMap((g) => g.items));
    const t60 = `${part(k60, 'Diagnosis')} An analyst sentence.`;
    const e60: ObservationEdit = { key: k60.key, scopeKey: 'family', ruleId: k60.ruleId, fingerprint: k60.fingerprint, textGenerated: k60.text!, text: t60, editedAt: '2026-12-10T10:00:00Z' };
    const y = await slide(big.c, big.rules, { [k60.key]: e60 });
    assert.equal(y.rows[0], `${cardName(k60)}${CONTINUED_C13}`);
    assertNoFragment(y);
  });

  test('a fund named "Alpha Inc. Growth Fund" makes no cut point in a generated row', async () => {
    const funds = Array.from({ length: 28 }, (_x, i) => (i === 3 ? fundOf(i, '1Y+3Y+5Y', 'Alpha Inc. Growth Fund Large and Midcap Fund-Regular(G)') : fundOf(i)));
    const { c, rules } = composeBook({ funds });
    const x = await slide(c, rules);
    const dia = part(perfCard(x.cards), 'Diagnosis');
    assert.ok(dia.includes('Alpha Inc. Growth Fund'));
    assert.equal(x.rows[0], `Diagnosis: ${dia}${CONTINUED_C13}`);
    assertNoFragment(x);
  });

  test('the level case (TC-7 amendment 4): the upload line falls back to its count before any row becomes its name', async () => {
    const items = Array.from({ length: 8 }, (_x, i) => ({ ids: [`h${i}`], label: `${nameOf(i)} held through a synthetic uploaded statement line ${i + 1}`, mark: LT_UPLOAD_CELL_NO_DATE }));
    const base = c07Facts({ overview: standardVM(), scope: 'family' });
    const facts: C07Facts = { ...base, details: uploadPageDetails('snapshot', items) };
    let seen = false;
    for (const n of [36, 38, 40, 42, 44, 45]) {
      const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)) });
      const plain = await slide(c, rules);
      const up = await slide(c, rules, {}, facts);
      const k = perfCard(up.cards);
      assertNoFragment(up);
      assert.ok(/read from an uploaded statement/.test(up.s.xml), `${n}: the count line is on the slide`);
      if (plain.result.cutForms[k.key]?.kind === 'parts' && up.result.cutForms[k.key]?.kind === 'parts') {
        // the five names would take the room the ruled sentence needs: the slide carries a shorter form of the line instead
        if (!up.s.xml.includes(items[0]!.label)) seen = true;
      }
    }
    assert.ok(seen, 'a case where the ruled sentence prints whole because the upload line took its count form');
  });

  test('the owner\'s ruling 24: a withheld part is left out of the row (DIV-03 passive pair; a synthetic CON-02 card); the note says a part is withheld', async () => {
    const { c, rules } = composeBook({ div: pair(PAPA, QUEBEC, true) });
    const x = await slide(c, rules);
    const d = divCard(x.cards);
    assert.ok(d.parts.some((p) => p.text === WORDING_AWAITING_OWNER), 'the screen card keeps the placeholder');
    assert.equal(x.rows.find((r) => r.startsWith('Evidence: ')), `${DIV_EV} Implication: The second fund adds little diversification.`);
    assert.ok(x.notes.includes(`A part of DIV-03 is withheld (${WORDING_AWAITING_OWNER}); the other parts are printed.`), x.notes);
    assert.ok(!x.rows.join(' ').includes(WORDING_AWAITING_OWNER));
    // a CON-02 card with its implication withheld (synthetic composition)
    const con = composed({ ruleId: 'CON-02', severity: 'watch' }, 0);
    const held = { ...con, text: { parts: { evidence: '', diagnosis: 'Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.', implication: 'An implication held back.' }, full: 'Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.' }, withheldParts: ['implication'] };
    const c2 = { ...sampleComposition([]), shown: [held] } as Composition;
    const y = await slide(c2, [], {});
    const row = y.rows.find((r) => r.startsWith('Diagnosis: Alpha AMC'))!;
    assert.equal(row, 'Diagnosis: Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.');
    assert.ok(y.notes.includes(`A part of CON-02 is withheld (${WORDING_AWAITING_OWNER}); the other parts are printed.`), y.notes);
  });

  test('EXPECTED GAP (TC-7 amendment 8, reported, C-13 not changed): C-13 builds at 14 long-named funds and refuses at 15, 28 and 60', async () => {
    // C-13 does not cut: an observation that does not fit an empty slide refuses the slide (C-13.ts), so a full deck with
    // C-13 is refused for these books and "continued on the Observations slide" is then reachable only through a deck that
    // has C-13 for a shorter book; a deck without C-13 ends the row with CONTINUED_NOT_IN_DECK (next test).
    for (const [n, builds] of [[14, true], [15, false], [28, false], [60, false]] as const) {
      const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)) });
      const vm = observationsVM(c, {}, rules);
      if (builds) {
        const { inv } = await deckOf((pptx) => renderC13(pptx, vm, opts));
        const all = inv.slides.flatMap((s) => s.shapes.map((o) => o.text)).join(' ');
        assert.ok(all.includes(part(perfCard(vm.groups.flatMap((g) => g.items)), 'Diagnosis')), `${n}: C-13 prints the whole sentence`);
      } else {
        await assert.rejects(deckOf((pptx) => renderC13(pptx, vm, opts)), /^Error: C-13: the observation PERF-06 \(behind on 1Y\+3Y\+5Y\) and the notes that must stay with it do not fit an empty slide/);
      }
    }
  });

  test('a deck without C-13: the 28-fund row ends with the note pointing to section 3 of the review; 60 funds: the name row with it', async () => {
    for (const [n, kind] of [[28, 'parts'], [60, 'name']] as const) {
      const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)) });
      const vm = observationsVM(c, {}, rules);
      const k = perfCard(vm.groups.flatMap((g) => g.items));
      const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, observationsInDeck: false, noObservations: 'it is not among the slides of this deck' }, opts));
      const row = inv.slides[0]!.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
      assert.equal(result.cutForms[k.key]?.kind, kind);
      assert.equal(row, kind === 'parts' ? `Diagnosis: ${part(k, 'Diagnosis')}${CONTINUED_NOT_IN_DECK}` : `${cardName(k)}${CONTINUED_NOT_IN_DECK}`);
      assert.equal(CONTINUED_NOT_IN_DECK, ' (the full text is in section 3 of the review, not in this deck)');
    }
  });
});
