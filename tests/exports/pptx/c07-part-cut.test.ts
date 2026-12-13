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
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { C07_ABBREVIATIONS, c07EditedUnits, c07Facts, c07GeneratedUnits, CONTINUED_C13, CONTINUED_NOT_IN_DECK, FAMILY_TITLE, renderC07, type C07Facts } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cardName, renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { SNAPSHOT_FAMILIES, type SnapshotFamily } from '../../../app/src/observations/snapshot.ts';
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

const titleOf = (card: ObservationCard): string => FAMILY_TITLE[(Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).find((f) => SNAPSHOT_FAMILIES[f].includes(card.ruleId))!];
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
    if (form.kind === 'name') {
      // the Moderator's decision D30 (10 Dec 2026): the family's title, never the rule id or the engine's subject
      assert.equal(row, `${titleOf(card)}${CONTINUED_C13}`);
      assert.ok(!row.includes(card.ruleId) && !row.includes(cardName(card)), row);
    }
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
    // W-104b: this was the family's title row (D30); the owner's ruling 23 of 10 Dec 2026 shortens the fund list instead
    test(`60 funds${div ? ', with a DIV-03 pair' : ' alone'}: the ruled sentence with its fund list shortened (ruling 23), then the note, never a fragment`, async () => {
      const { c, rules } = composeBook({ funds: Array.from({ length: 60 }, (_x, i) => fundOf(i)), div: div ? pair() : null });
      const x = await slide(c, rules);
      const k = perfCard(x.cards);
      const f = x.result.cutForms[k.key]!;
      assert.ok(f.kind === 'short' && f.names >= 1 && f.names <= 58 && f.names + f.others === 60, JSON.stringify(f));
      const K = f.kind === 'short' ? f.names : 0;
      assert.equal(x.rows[0], `Diagnosis: ${Array.from({ length: K }, (_x, i) => nameOf(i)).join(', ')} and ${60 - K} other funds lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than continued monitoring.${CONTINUED_C13}`);
      // W-104c: D52 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it) replaced TC-8
      // amendment 5's reading: K is taken in the room the other rows leave, so DIV-03 prints whole, as before the list was shortened
      if (div) assert.equal(x.rows.find((r) => r.startsWith('Evidence: ')), DIV_ROW, 'DIV-03 prints whole, as before the list was shortened (D52; ruling 25 order)');
      assertNoFragment(x);
      assertContentArea(x.s);
    });
  }

  test('36 funds with a DIV-03 pair: both rows are cut at part ends; DIV-03 keeps its names and figure (Evidence alone), PERF-06 its ruled sentence [W-115a1: now 41 funds]', async () => {
    // W-115a1 re-pin (D103 E6: the OK data-quality lines no longer take room; the algorithm is unchanged): at 36 to 40 funds
    // DIV-03 now prints whole; 41 funds reach the same case (both rows cut at part ends)
    const { c, rules } = composeBook({ funds: Array.from({ length: 41 }, (_x, i) => fundOf(i)), div: pair() });
    const x = await slide(c, rules);
    const d = divCard(x.cards);
    assert.deepEqual(x.result.cutForms[d.key], { kind: 'parts', count: 1 });
    // W-104c (ticket check 13, amendment 4): here PERF-06 is cut at a part end (its ruled sentence whole), not a shortened list
    assert.deepEqual(x.result.cutForms[perfCard(x.cards).key], { kind: 'parts', count: 1 });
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
      if (f?.kind === 'name') assert.equal(row, `Overlap${CONTINUED_C13}`);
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
    // W-104b: PERF-06, picked first (the larger floor), now takes its shortened list (the owner's ruling 23) before its title
    assert.equal(x.result.cutForms[k.key]?.kind, 'short', 'PERF-06 has the larger floor');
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
    // W-115d1a re-pin (D150 (M4), D151 (3); ticket check 27 amendment 3): one voice, no reason, the where-sentence by card key
    assert.ok(x.notes.includes('1 further finding needing attention is not on this slide. It is on the Observations slide.'), x.notes);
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
    assert.equal(y.rows[0], `Fund quality${CONTINUED_C13}`);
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
    // W-115a1 re-pin (D106 R2; D102): the withheld sentence names no rule and carries no mark
    assert.ok(x.notes.includes('A part of a finding on this slide is withheld; the other parts are printed.'), x.notes);
    assert.ok(!x.rows.join(' ').includes(WORDING_AWAITING_OWNER));
    // a CON-02 card with its implication withheld (synthetic composition)
    const con = composed({ ruleId: 'CON-02', severity: 'watch' }, 0);
    const held = { ...con, text: { parts: { evidence: '', diagnosis: 'Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.', implication: 'An implication held back.' }, full: 'Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.' }, withheldParts: ['implication'] };
    const c2 = { ...sampleComposition([]), shown: [held] } as Composition;
    const y = await slide(c2, [], {});
    const row = y.rows.find((r) => r.startsWith('Diagnosis: Alpha AMC'))!;
    assert.equal(row, 'Diagnosis: Alpha AMC at 18.00% and Beta AMC at 17.00%: neither breaches the cap.');
    assert.ok(y.notes.includes('A part of a finding on this slide is withheld; the other parts are printed.'), y.notes);
  });

  test('W-119a (was the EXPECTED GAP of TC-7 amendment 8): C-13 builds at 14, 15, 28 and 60 long-named funds; the C-07 row\'s "(continued on the Observations slide)" points at slides that hold the rest', async () => {
    // W-119a: a long generated finding continues on the following Observations slides, cut only between funds (the
    // Moderator's decisions D26 and D34 under the owner's delegation of 10 Dec 2026). 14 funds: one slide, as before.
    // W-115a1 re-pin (D103 E6: no "Data quality: OK." line under an OK bullet): 15 funds now fit one slide, 16 split (was 15)
    for (const [n, pages] of [[14, 1], [15, 1], [16, 2], [28, 2], [60, 4]] as const) {
      const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)) });
      const vm = observationsVM(c, {}, rules);
      const k = perfCard(vm.groups.flatMap((g) => g.items));
      const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
      assert.equal(result.pages, pages, `${n}`);
      const pieces = inv.slides.map((s) => s.shapes.filter((o) => / bullets$/.test(o.name)).flatMap((o) => o.text.split(NL))
        .filter((l) => !l.startsWith('Data quality:')).map((l) => l.replace(/^\u2022 /, '').replace(/^.*? \(continued\): /, '')).join(' '));
      assert.equal(pieces.join(' '), k.text, `${n}: the slides hold the whole finding, once`);
      assert.ok(pieces[0]!.startsWith(part(k, 'Diagnosis')), `${n}: C-13 prints the whole sentence first`);
      for (let i = 0; i < n; i++) assert.equal(pieces.filter((p) => p.includes(`${nameOf(i)} 1Y:`)).length, 1, `${n}: F${i + 1} on one slide`);
      for (let i = 0; i < n; i++) assert.ok(pieces.findIndex((p) => p.includes(`${nameOf(i)} 1Y:`)) === pieces.findIndex((p) => p.includes(`${nameOf(i)} 5Y:`)), `${n}: F${i + 1}'s readings together`);
      if (n >= 28) {
        const x = await slide(c, rules);
        assert.ok(x.rows[x.result.attention.indexOf(k.key)]!.endsWith(CONTINUED_C13), `${n}: the C-07 row continues on the Observations slide`);
      }
    }
  });

  // W-104b (the Moderator's decision D12 as re-thought for W-104b): 60 funds was the title row; now the shortened list
  test('a deck without C-13: the 28-fund row ends with the note pointing to section 3 of the review; 60 funds: the shortened list with it', async () => {
    for (const [n, kind] of [[28, 'parts'], [60, 'short']] as const) {
      const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)) });
      const vm = observationsVM(c, {}, rules);
      const k = perfCard(vm.groups.flatMap((g) => g.items));
      const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, observationsInDeck: false, noObservations: 'it is not among the slides of this deck' }, opts));
      const row = inv.slides[0]!.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
      assert.equal(result.cutForms[k.key]?.kind, kind);
      const f = result.cutForms[k.key]!;
      const K = f.kind === 'short' ? f.names : 0;
      assert.equal(row, kind === 'parts' ? `Diagnosis: ${part(k, 'Diagnosis')}${CONTINUED_NOT_IN_DECK}`
        : `Diagnosis: ${Array.from({ length: K }, (_x, i) => nameOf(i)).join(', ')} and ${n - K} other funds lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than continued monitoring.${CONTINUED_NOT_IN_DECK}`);
      if (kind === 'short') assert.ok(K >= 1 && K <= n - 2, String(K));
      // W-115d1a re-pin (D148 (6), D151; ticket item A7): no pointer to the screen's section
      assert.equal(CONTINUED_NOT_IN_DECK, ' (the full text is not in this deck)');
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// W-104a fix 1 (reviews V-111a F1, F2; V-111b F1, F4, N1)

const C = CONTINUED_C13;
const ws = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A PERF-06 book of n funds with one analyst edit of `text` on its card. */
async function editedSlide(n: number, text: string, div = false) {
  const { c, rules } = composeBook({ funds: Array.from({ length: n }, (_x, i) => fundOf(i)), div: div ? pair() : null });
  const k = perfCard(observationsVM(c, {}, rules).groups.flatMap((g) => g.items));
  const edit: ObservationEdit = { key: k.key, scopeKey: 'family', ruleId: k.ruleId, fingerprint: k.fingerprint, textGenerated: k.text!, text, editedAt: '2026-12-10T10:00:00Z' };
  const x = await slide(c, rules, { [k.key]: edit });
  // the whole text of the row's box up to its data-quality line (an edit may hold a line break)
  const box = x.s.shapes.find((o) => o.name === `C-07 attention ${x.result.attention.indexOf(k.key) + 1}`)!.text;
  // W-115a1 re-pin (D103 E6): an OK card prints no data-quality line on the deck, so the row is then the whole box
  const dq = box.lastIndexOf(`${NL}Data quality:`);
  return { x, row: dq >= 0 ? box.slice(0, dq) : box, k };
}
/** The edited-row oracle: the row is the whole text, the family's last-resort row, or the first k of the INTENDED sentences
 * (as the test built them, never as the code split them) followed by exactly the continuation note. */
function assertEditedRow(row: string, sentences: readonly string[], text: string): void {
  if (row === text || row === `Fund quality${C}`) return;
  assert.ok(row.endsWith(C), `ends with the note: ${row.slice(-160)}`);
  const head = ws(row.slice(0, -C.length));
  const ok = sentences.some((_s, k) => ws(sentences.slice(0, k + 1).join(' ')) === head);
  assert.ok(ok, `the row ends at an intended sentence end: ...${head.slice(-160)}`);
}

describe('W-104a fix 1: an edited row is split only at an accepted sentence end; a unit always ends a sentence; the last-resort row is the family title', () => {
  test('the splitter: abbreviations, figures, initials, "No. 1", a lower-case word after a full stop, "?" and "!"', () => {
    assert.deepEqual(c07EditedUnits('The gap is 3.25% a year. The rest is kept.'), ['The gap is 3.25% a year.', 'The rest is kept.']);
    assert.deepEqual(c07EditedUnits('They lag on 1Y, 3Y and 5Y. Next we review.'), ['They lag on 1Y, 3Y and 5Y.', 'Next we review.']);
    assert.deepEqual(c07EditedUnits('Met A. Kumar on Monday. He agreed.'), ['Met A. Kumar on Monday.', 'He agreed.']);
    assert.deepEqual(c07EditedUnits('It is the No. 1 fund. It stays.'), ['It is the No. 1 fund.', 'It stays.']);
    assert.deepEqual(c07EditedUnits('Sold in parts etc. and kept the rest. Done.'), ['Sold in parts etc. and kept the rest.', 'Done.']);
    assert.deepEqual(c07EditedUnits('Moved Rs. 5 lakh into Alpha Fund Ltd. Direct plan, e.g. After the review. Then more.'), ['Moved Rs. 5 lakh into Alpha Fund Ltd. Direct plan, e.g. After the review.', 'Then more.']);
    // W-119b (part B, the reviews' "Yahoo! Finance" residual): after "!" or "?" a split needs a lower-case-initial word
    // before the mark, so "Yes! It is." (a capitalised word before "!") stays one unit: in doubt no split (changed pin)
    assert.deepEqual(c07EditedUnits('Is it right? Yes! It is.'), ['Is it right?', 'Yes! It is.']);
    assert.deepEqual(c07EditedUnits('Pvt. Ltd. Co. Corp. Mr. Mrs. Ms. Dr. St. Vs. Viz. I.e. Etc. Approx. Est. Sr. Jr. Inc. End.'), ['Pvt. Ltd. Co. Corp. Mr. Mrs. Ms. Dr. St. Vs. Viz. I.e. Etc. Approx. Est. Sr. Jr. Inc. End.']);
    assert.deepEqual(c07EditedUnits('no split point at all'), ['no split point at all']);
    for (const w of ['rs', 'ltd', 'govt', 'mgmt', 'sept', 'cr', 'lk', 'dec']) assert.ok(C07_ABBREVIATIONS.includes(w), w);
    assert.ok(!C07_ABBREVIATIONS.includes('lakh'), '"lakh" is a word, not an abbreviation');
  });

  test('fix 2: inner full stops, the longer list and the no-vowel / short-capital safety net; plain sentences still split', () => {
    // the reviewers' cases, verbatim
    assert.deepEqual(c07EditedUnits('The U.S. Equity fund fell. Next.'), ['The U.S. Equity fund fell.', 'Next.']);
    assert.deepEqual(c07EditedUnits('Since March the fund invests in the U.S. Technology names hold most of it. Then it fell.'), ['Since March the fund invests in the U.S. Technology names hold most of it.', 'Then it fell.']);
    for (const w of ['U.K.', 'p.a.', 'H.D.F.C.', 'e.g.', 'i.e.', 'Mgmt.', 'Govt.', 'Sept.', 'Dept.', 'Qtr.', 'Avg.', 'Yrs.', 'Pvt.', 'Ltd.', 'Sr.', 'Co.', 'Cr.']) {
      assert.deepEqual(c07EditedUnits(`The note on the ${w} Board was read. Next.`), [`The note on the ${w} Board was read.`, 'Next.'], w);
    }
    // a plain text of three sentences is still three units (the net must not make everything one unit)
    assert.deepEqual(c07EditedUnits('The fund fell this year. The benchmark rose by more. Their gap widened again.'), ['The fund fell this year.', 'The benchmark rose by more.', 'Their gap widened again.']);
    assert.equal(c07EditedUnits('Returns lagged on 1Y, 3Y and 5Y. The review follows. It ends here.').length, 3);
    // a sentence ending in a figure still ends there (a number has no letter; a decimal is not an inner full stop)
    assert.deepEqual(c07EditedUnits('It was moved in tranche 25. The gap is 12.5%. Next.'), ['It was moved in tranche 25.', 'The gap is 12.5%.', 'Next.']);
  });

  test('the code review\'s counterexample, verbatim: 30 natural sentences with "Rs. N lakh", "Fund Ltd. Direct", "e.g. after"', async () => {
    const sentences = Array.from({ length: 30 }, (_x, j) => `The client moved Rs. ${j + 1} lakh into Alpha Growth Fund Ltd. Direct plan, e.g. after the March review, in tranche ${j + 1}.`);
    const text = sentences.join(' ');
    const { x, row } = await editedSlide(28, text);
    assert.doesNotMatch(row, /Rs\. \(continued|Ltd\. \(continued|e\.g\. \(continued/, row.slice(-160));
    assert.match(row, new RegExp(`in tranche \\d+\\.${C.replace(/[()]/g, '\\$&')}$`), row.slice(-160));
    assertEditedRow(row, sentences, text);
    assertContentArea(x.s);
  });

  test('the financial review\'s counterexample: 28 and 30 funds with DIV-03, the sentence then 20 to 40 notes "e.g. on Rs. 2.5 Cr"', async () => {
    for (const [n, notes] of [[28, 20], [30, 40]] as const) {
      const first = `${fundOf(0).name} lags its benchmark.`;
      const sentences = [first, ...Array.from({ length: notes }, (_x, j) => `Note ${j + 1}: the gap is 3.25% a year, e.g. on Rs. 2.5 Cr of holdings.`)];
      const text = sentences.join(' ');
      const { row } = await editedSlide(n, text, true);
      assert.doesNotMatch(row, /e\.g\. on Rs\. \(continued|e\.g\. \(continued/, row.slice(-160));
      assertEditedRow(row, sentences, text);
    }
  });

  test('a fuzz of 520 edited texts through the real composer, view-model and renderC07: every row is whole, the last-resort row, or whole sentences then the note', async () => {
    let seed = 104;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const makers: Array<(j: number) => string> = [
      (j) => `The client moved Rs. ${j} lakh into Alpha Growth Fund Ltd. Direct plan, e.g. after the March review, in tranche ${j}.`,
      (j) => `The gap is ${j}.25% a year on the 1Y, 3Y and 5Y readings.`,
      () => `A. Kumar reviewed the No. 1 fund in the category.`,
      () => `The units were sold in parts etc. and the rest kept.`,
      () => `Is the fund still right for the client?`,
      () => `The fund beat its benchmark!`,
      () => `Mr. Rao and Dr. Iyer met Beta Pvt. Ltd. Co. on St. Mark Road vs. the plan.`,
      (j) => `It returned approx. ${j}.5% against est. 11% i.e. Less than hoped, viz. Two points.`,
      (j) => `Plan ${j} closed in March.`,
      // fix 2 ingredients: inner full stops, the longer list, the no-vowel and short-capital words
      (j) => `The fund invests in the U.S. Equity market at ${j}.5% p.a. Before costs as the U.K. Desk reported.`,
      () => `The Govt. Bond sleeve and the Mgmt. Fee rose in Sept. Last year per the H.D.F.C. Note.`,
      (j) => `The Avg. Return over ${j} Yrs. Was below the Qtr. Target of the Dept. Head.`,
      () => `The fund house Pvt. Ltd. Co. And its Sr. Manager agreed.`,
      // a run-on sentence taller than the column: an edit that starts with it can only be the last-resort row
      () => `${Array.from({ length: 50 }, (_x, i) => nameOf(i)).join(', ')} lag the benchmark, e.g. on Rs. 3 Cr.`,
    ];
    let cut = 0;
    let last = 0;
    for (let t = 0; t < 520; t++) {
      const count = 1 + Math.floor(rnd() * 45);
      const sentences = Array.from({ length: count }, (_x, j) => pick(makers)(j + 1));
      const text = sentences.join(pick([' ', ' ', ' ', '  ', String.fromCharCode(10)]));
      const { row } = await editedSlide(pick([1, 8, 28]), text, rnd() < 0.3);
      assertEditedRow(row, sentences, text);
      if (row === `Fund quality${C}`) last++;
      else if (row !== text) cut++;
    }
    assert.ok(cut > 50 && last > 0, `cut ${cut}, last resort ${last}`);
  });

  test('the real CON-02 (Review Only): its one sentence across Diagnosis and Implication is one unit; beside long rows it prints whole or as "Concentration (continued ...)", never "... book, (continued"', async () => {
    const houses = (a: string, b: string) => figure([{ key: 'house-a', name: a, pct: 19 }, { key: 'house-b', name: b, pct: 15 }, { key: 'house-c', name: 'House C', pct: 10 }]);
    const forms = new Set<string>();
    for (const len of [0, 900, 2500, 4000]) {
      for (const n of [0, 30, 45]) {
        const a = `House A ${'Synthetic Mutual Fund Name '.repeat(len / 27 | 0)}Mutual Fund`.replace(/\s+/g, ' ');
        const rules: AnyRule[] = [CON_02, ...(n ? [PERF_06] : []), DIV_03];
        const metrics = { 'amc.rows': houses(a, 'House B Mutual Fund'), 'amc.top2Pct': figure(34), ...(n ? { 'perf.byFund.vsBenchmark': val(Array.from({ length: n }, (_x, i) => fundOf(i))) } : {}), ...pair() };
        const c = composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules);
        const x = await slide(c, rules);
        const k = x.cards.find((q) => q.ruleId === 'CON-02')!;
        assert.deepEqual(k.parts.map((p) => p.label), ['Diagnosis', 'Implication']);
        assert.ok(part(k, 'Diagnosis').endsWith('more than a third of the mutual fund book,'), part(k, 'Diagnosis'));
        assert.equal(c07GeneratedUnits(k).length, 1, 'one unit: the part ending in "," is joined with the next');
        const i = x.result.attention.indexOf(k.key);
        if (i < 0) { forms.add('not on the slide'); continue; }
        const row = x.rows[i]!;
        assert.doesNotMatch(row, /book, \(continued/, row);
        const f = x.result.cutForms[k.key];
        if (f === undefined) { assert.equal(row, `Diagnosis: ${part(k, 'Diagnosis')} Implication: so new money is better directed to other houses.`); forms.add('whole'); }
        else { assert.equal(row, `Concentration${C}`); forms.add('last resort'); }
        assertNoFragment(x);
        assertContentArea(x.s);
      }
    }
    assert.ok(forms.has('whole') && forms.has('last resort'), [...forms].join(', '));
  });

  // W-104b: 60 funds now print the shortened list (the owner's ruling 23); the title row stays for a list whose FIRST name
  // with the rest of the sentence does not fit (three synthetic names of about 5,000 characters; TC-8 amendment 6)
  test('the last-resort rows (D30): "Fund quality" when even one name and the sentence do not fit, alone and beside DIV-03; "Overlap" for DIV-03; never a rule id or a source key', async () => {
    const giant = (i: number) => `G${i + 1} ${'Synthetic Giant Fund Name Segment '.repeat(150).trim()} Fund-Reg(G)`;
    for (const div of [false, true]) {
      const { c, rules } = composeBook({ funds: Array.from({ length: 3 }, (_x, i) => fundOf(i, '1Y+3Y+5Y', giant(i))), div: div ? pair() : null });
      const x = await slide(c, rules);
      assert.equal(x.rows[0], `Fund quality${C}`);
      assert.deepEqual(x.result.cutForms[perfCard(x.cards).key], { kind: 'name' });
      assert.ok(!x.rows.join(' | ').includes('PERF-06') && !x.rows.join(' | ').includes('scheme-a'));
    }
    const long = (s: string) => `${s} ${'Very Long Synthetic Fund Name Segment '.repeat(18).trim()} Fund-Reg(G)`;
    const { c, rules } = composeBook({ funds: Array.from({ length: 30 }, (_x, i) => fundOf(i)), div: pair(long('Papa'), long('Quebec')) });
    const x = await slide(c, rules);
    assert.deepEqual(x.rows.filter((r) => r.endsWith(C)), [`Fund quality${C}`, `Overlap${C}`]);
    assert.ok(!x.rows.join(' | ').includes('scheme-a|scheme-b') && !x.rows.join(' | ').includes('DIV-03 ('));
  });

  test('fix 2: a card whose only part is withheld does not throw; it is left out like a card without text, with the composer\'s reason', async () => {
    const con = composed({ ruleId: 'CON-01' }, 0);
    const held = { ...con, withheldParts: ['diagnosis'] };
    const c2 = { ...sampleComposition([]), shown: [held] } as Composition;
    const y = await slide(c2, [], {});
    assert.deepEqual(y.cards[0]!.parts.map((p) => p.text), [WORDING_AWAITING_OWNER]);
    // W-115a1 re-pin (D106; ticket check 19 amendment 6): no rule id in the row or the count (the composer's reason, a mark,
    // stays for W-115b)
    // W-115b re-pin (D123 (1)): the composer's reason loses its mark on the deck (D119's words for a text not ready to print)
    // W-115d1b re-pin (the Moderator's decision D145 (1); ticket item B9; amendment 6): every part withheld, "finding"
    assert.ok(y.rows.includes('Concentration: 1 finding; its text is left out (every part withheld).'), y.rows.join(' | '));
    assert.ok(y.notes.includes('1 finding is left out of this slide: 1 with every part withheld.'), y.notes);
    assert.ok(!`${y.rows.join(' ')} ${y.notes}`.includes(WORDING_AWAITING_OWNER));
  });
});
