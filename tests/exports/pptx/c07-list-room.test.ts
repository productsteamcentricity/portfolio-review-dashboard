// covers: I-34 M5b E-132 U-61 AC-20
// W-104c: a shortened fund list (the owner's ruling 23 of 10 Dec 2026, "Shorten the list (Recommended)") takes only the
// room the other rows leave. D52, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn
// it): "a shortened list (the owner's ruling 23) must not cost another finding its sentences. The other rows keep the form
// they had beside the bare title row before W-104b (whole, where they were whole), and the list takes the room that is
// left: as many names as fit THERE, then "and N other funds" and the approved tail. Only if not even one name fits in that
// room do the other rows give way, part by part in the existing order, until one name fits; if it still does not, the
// title row stays (D30)." D57 (the Moderator's, same delegation): no minimum above one name. Before W-104c the list was
// sized with every other row at its floor, so a DIV-03 pair printed its Evidence alone beside a long list (V-125a F1).
// Through the real PERF-06, DIV-03 and CON-02 rules, composer, view-model and renderC07. Synthetic names only (the
// shortened-list test's names, each holding ", " and " and "); each expected text below is worked out by hand from the
// rows the slide printed before W-104b (the bare title row "Fund quality" beside whole rows).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, fillTemplate, type AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_06, PERF_06_SWITCH_READINGS, PERF_06_SWITCH_TEXT } from '../../../app/src/observations/rules/perf-06.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { CON_02 } from '../../../app/src/observations/rules/con-02.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit } from '../../../app/src/views/observations-vm.ts';
import { c07Facts, CONTINUED_C13, CONTINUED_NOT_IN_DECK, renderC07, type C07CutForm } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';

const NL = String.fromCharCode(10);
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
/** The shortened-list test's synthetic name of exactly `len` characters, holding ", " and " and ". */
const nameOf = (i: number, len: number): string => {
  const s = `F${String(i + 1).padStart(3, '0')} A and B, Large Midcap Opportunities Fund Synthetic Growth Segment Synthetic Growth Segment Synthetic`.slice(0, len - 8);
  return `${s.endsWith(' ') ? `${s.slice(0, -1)}x` : s} Plan(G)`;
};
type Set3 = '1Y+3Y+5Y' | '1Y+3Y';
const fundOf = (i: number, name: string, v: Set3 = '1Y+3Y+5Y') => ({
  key: `${v}-${i}`, name, category: 'Large & Mid Cap Fund', bench: BENCH,
  r1y: 8 - i * 0.01, bm1y: 9.25, r3y: 12 - i * 0.01, bm3y: 13.5, r5y: v === '1Y+3Y+5Y' ? 14 - i * 0.01 : 16 + i * 0.01, bm5y: 15.75,
});
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const pair = () => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct: 41.2, commonCompanies: 20 }]),
  'overlap.funds': figure([{ index: 0, sourceKey: 'scheme-a', label: PAPA, weightPct: 15, passive: false }, { index: 1, sourceKey: 'scheme-b', label: QUEBEC, weightPct: 10, passive: false }]),
});
const houses = () => ({ 'amc.rows': figure([{ key: 'house-a', name: 'House A Mutual Fund', pct: 19 }, { key: 'house-b', name: 'House B Mutual Fund', pct: 15 }, { key: 'house-c', name: 'House C', pct: 10 }]), 'amc.top2Pct': figure(34) });
/** DIV-03 whole, figures first (the owner's ruling 25): the row it printed beside the bare title row before W-104b. */
const DIV_EV = `Evidence: ${PAPA} and ${QUEBEC} share 41.20% of their holdings.`;
const DIV_ROW = `${DIV_EV} Diagnosis: Two active fees are being paid for substantially the same portfolio. Implication: The second fund adds little diversification.`;
/** The analyst's long synthetic edit of the DIV-03 card (ticket check 13, amendment 3). */
const sentenceOf = (i: number) => `Sentence ${i + 1} of the analyst note says the two funds overlap a great deal in this synthetic case.`;
/** An edit whose first sentence alone is very long (`g` repeats), then three short sentences: its floor is that sentence. */
const giantOf = (g: number) => `The analyst's first synthetic sentence runs on ${'and on about the same two overlapping funds '.repeat(g).trim()}.`;
const editText = (m: number, g = 0) => (g > 0 ? [giantOf(g), ...Array.from({ length: m }, (_x, i) => sentenceOf(i))] : Array.from({ length: m }, (_x, i) => sentenceOf(i))).join(' ');
/** The owner's sentence after the fund list (all three readings), filled from the approved template, not from C-07. */
const TAIL = (() => { const t = fillTemplate(PERF_06_SWITCH_TEXT.replace('{fund_list}', ''), { lag_verb: 'lag', pronoun: 'they', warrant_verb: 'warrant', lag_readings: PERF_06_SWITCH_READINGS['1Y+3Y+5Y']! }); assert.ok('text' in t); return t.text; })();
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };

type Case = { n: number; len: number; div?: boolean; con?: boolean; edit?: number; giant?: number; noC13?: boolean; second?: number };
function compose(sc: Case): { c: Composition; rules: AnyRule[] } {
  const rules: AnyRule[] = [PERF_06, ...(sc.div ? [DIV_03] : []), ...(sc.con ? [CON_02] : [])];
  const funds = [...Array.from({ length: sc.n }, (_x, i) => fundOf(i, nameOf(i, sc.len))), ...Array.from({ length: sc.second ?? 0 }, (_x, i) => fundOf(500 + i, nameOf(500 + i, sc.len), '1Y+3Y'))];
  const metrics = { 'perf.byFund.vsBenchmark': val(funds), ...(sc.div ? pair() : {}), ...(sc.con ? houses() : {}) };
  return { c: composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), rules };
}
async function slide(sc: Case) {
  const { c, rules } = compose(sc);
  let edits: Record<string, ObservationEdit> = {};
  if (sc.edit) {
    const k = observationsVM(c, {}, rules).groups.flatMap((g) => g.items).find((x) => x.ruleId === 'DIV-03')!;
    edits = { [k.key]: { key: k.key, scopeKey: 'family', ruleId: k.ruleId, fingerprint: k.fingerprint, textGenerated: k.text!, text: editText(sc.edit, sc.giant ?? 0), editedAt: '2026-12-10T10:00:00Z' } };
  }
  const vm = observationsVM(c, edits, rules);
  const cards = vm.groups.flatMap((g) => g.items);
  const { bytes, inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, ...(sc.noC13 ? { observationsInDeck: false, noObservations: 'it is not among the slides of this deck' } : {}) }, opts));
  const s = inv.slides[0]!;
  const rowOf = (key: string) => s.shapes.find((o) => o.name === `C-07 attention ${result.attention.indexOf(key) + 1}`)!.text.split(NL)[0]!;
  const card = (id: string): ObservationCard | undefined => cards.find((k) => k.ruleId === id);
  return { bytes, s, result, cards, rowOf, card };
}
const kindOf = (f: C07CutForm | undefined): string => (f === undefined ? 'whole' : f.kind === 'short' ? `short K=${f.names} N=${f.others}` : f.kind === 'parts' ? `parts ${f.count}` : f.kind);

/** The shortened row worked out by hand: the first K names as the rule joins them, "and N other funds", the owner's tail, the note. */
const shortRow = (K: number, n: number, len: number, note = CONTINUED_C13) => `Diagnosis: ${Array.from({ length: K }, (_x, i) => nameOf(i, len)).join(', ')} and ${n - K} other funds${TAIL}${note}`;
type X = Awaited<ReturnType<typeof slide>>;
/** PERF-06's row is the shortened list (K, n - K), printed whole; the owner's sentence and "and N other funds" never in part. */
function assertShort(x: X, K: number, n: number, len: number, note = CONTINUED_C13): void {
  const k = x.card('PERF-06')!;
  assert.deepEqual(x.result.cutForms[k.key], { kind: 'short', names: K, others: n - K });
  assert.ok(K >= 1 && n - K >= 2, `K + N = n with N >= 2: ${K} + ${n - K}`);
  assert.equal(x.rowOf(k.key), shortRow(K, n, len, note));
  assert.ok(!x.rowOf(k.key).includes('1 other fund '), 'never "1 other fund"');
}
/** A row printed whole: no cut form, no continuation note (the form it had beside the bare title row before W-104b). */
function assertWhole(x: X, id: string, text?: string): void {
  const k = x.card(id)!;
  assert.equal(x.result.cutForms[k.key], undefined, `${id} whole: ${kindOf(x.result.cutForms[k.key])}`);
  const row = x.rowOf(k.key);
  assert.ok(!row.endsWith(CONTINUED_C13) && !row.endsWith(CONTINUED_NOT_IN_DECK), row.slice(-120));
  if (text !== undefined) assert.equal(row, text);
}

describe('W-104c: the shortened list takes only the room the other rows leave (D52, the Moderator\'s decision under the owner\'s delegation of 10 Dec 2026)', () => {
  test('the reproducing case, 22 funds of 100 characters beside a DIV-03 pair: DIV-03 prints whole again; the list keeps 19 names (it printed 20 and cut DIV-03 to its Evidence) [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 22, K 19 + 3.
    const x = await slide({ n: 25, len: 100, div: true });
    assertShort(x, 22, 25, 100);
    assertWhole(x, 'DIV-03', DIV_ROW);
    assertContentArea(x.s);
  });

  test('the hand example, 40 funds of 56 characters beside a DIV-03 pair: K = 36, N = 4 (was 38 + 2 with DIV-03 at its Evidence), DIV-03 whole [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 40, K 36 + 4.
    const x = await slide({ n: 46, len: 56, div: true });
    assertShort(x, 42, 46, 56);
    assertWhole(x, 'DIV-03', DIV_ROW);
    assertContentArea(x.s);
  });

  test('beside DIV-03 and CON-02 (20 funds of 100 characters): both other rows whole; the list 16 + 4 (was 17 + 3 with DIV-03 at its Evidence) [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 20, K 16 + 4.
    const x = await slide({ n: 24, len: 100, div: true, con: true });
    assertShort(x, 21, 24, 100);
    assertWhole(x, 'DIV-03', DIV_ROW);
    assertWhole(x, 'CON-02');
    assertContentArea(x.s);
  });

  test('134 funds of 100 characters beside DIV-03 (and CON-02): the extreme list still leaves the other rows whole (19 + 115; 16 + 118) [W-115a1: re-measured, the numbers in the comment below]', async () => {
    const a = await slide({ n: 134, len: 100, div: true });
    // W-115a1 re-pin (D103 E6: the OK data-quality lines no longer take room): 22 + 112 (was 19 + 115), 21 + 113 (was 16 + 118)
    assertShort(a, 22, 134, 100);
    assertWhole(a, 'DIV-03', DIV_ROW);
    const b = await slide({ n: 134, len: 100, div: true, con: true });
    assertShort(b, 21, 134, 100);
    assertWhole(b, 'DIV-03', DIV_ROW);
    assertWhole(b, 'CON-02');
  });

  test('no long list (10 funds): the ruled sentence prints whole as its Diagnosis part, nothing shortened, DIV-03 whole (unchanged)', async () => {
    const x = await slide({ n: 10, len: 56, div: true });
    const k = x.card('PERF-06')!;
    assert.deepEqual(x.result.cutForms[k.key], { kind: 'parts', count: 1 });
    assert.ok(x.rowOf(k.key).endsWith(`${TAIL}${CONTINUED_C13}`) && !x.rowOf(k.key).includes('other funds'), x.rowOf(k.key).slice(-160));
    assertWhole(x, 'DIV-03', DIV_ROW);
  });

  test('no Observations slide in the deck (40 x 56 + DIV-03): the list 35 + 5 with the "not in this deck" note, DIV-03 whole [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 40, K 35 + 5.
    // W-115d1a re-pin (the Moderator's decision D151 under the owner's delegation of 10 Dec 2026; ticket item A7): the note
    // "not in this deck" lost its pointer to the screen and is shorter, so at n 45 the whole sentence fits again (parts 1); n is
    // raised to stay in the shortening regime and re-measured (the algorithm is unchanged). Was: n 45, K 41 + 4.
    const x = await slide({ n: 46, len: 56, div: true, noC13: true });
    assertShort(x, 42, 46, 56, CONTINUED_NOT_IN_DECK);
    assertWhole(x, 'DIV-03', DIV_ROW);
    assertContentArea(x.s);
  });

  test('two long lists (40 funds on all three readings, 40 on 1Y and 3Y): the lower card of the family gives way first, the other is shortened beside DIV-03 whole [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 40 (+ 40), K 36 + 4.
    const x = await slide({ n: 48, len: 56, div: true, second: 40 });
    const perf = x.cards.filter((k) => k.ruleId === 'PERF-06');
    assert.equal(perf.length, 2);
    assert.equal(perf.filter((k) => x.result.attention.includes(k.key)).length, 1, 'one PERF-06 row on the slide');
    assertShort(x, 42, 48, 56);
    assertWhole(x, 'DIV-03', DIV_ROW);
  });

  test('ticket check 13 amendment 3, an analyst\'s edit of 20 sentences beside 20 x 100 + CON-02: one name fits in the room left (K = 1, N = 19), the edit and CON-02 whole [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 20, K 1 + 19 (the edit and CON-02 still whole; the list takes the room they leave: now 6 names).
    const x = await slide({ n: 24, len: 100, div: true, con: true, edit: 20 });
    assertShort(x, 6, 24, 100);
    assertWhole(x, 'DIV-03', editText(20));
    assertWhole(x, 'CON-02');
    assertContentArea(x.s);
  });

  test('ticket check 13 amendment 3, an edit of 25 sentences beside 40 x 56 + CON-02: not one name fits in the room left, so the edit gives way sentence by sentence until one does (20 of 25), and the list takes what that leaves (3 + 37) [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 40 and an edit of 25 sentences giving way to 20, K 3 + 37; now an edit of 30 giving way to 26, K 3 + 45.
    const x = await slide({ n: 48, len: 56, div: true, con: true, edit: 30 });
    const d = x.card('DIV-03')!;
    assert.deepEqual(x.result.cutForms[d.key], { kind: 'parts', count: 26 });
    assert.equal(x.rowOf(d.key), `${editText(26)}${CONTINUED_C13}`);
    assertShort(x, 3, 48, 56);
    assertWhole(x, 'CON-02');
    assertContentArea(x.s);
  });

  test('a row already at its floor in the room left (an edit whose first sentence is very long): the list and that row as before W-104c (3 + 37, the long sentence alone) [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: a giant of 48 alone (no CON-02); without CON-02 no giant now leaves the row at its floor (49-50 whole, 51-52 three
    // parts, 53 the title row), so CON-02 is added and the giant is 52.
    const x = await slide({ n: 40, len: 56, div: true, con: true, edit: 3, giant: 52 });
    const d = x.card('DIV-03')!;
    assert.deepEqual(x.result.cutForms[d.key], { kind: 'parts', count: 1 });
    assert.equal(x.rowOf(d.key), `${giantOf(52)}${CONTINUED_C13}`);
    assertShort(x, 3, 40, 56);
  });

  test('not even one name fits with the other rows at their floor: the title row (D30) prints, never part of the owner\'s sentence [W-115a1: re-measured, the numbers in the comment below]', async () => {
    // W-115a1 re-pin (D103 E6: an OK card's "Data quality: OK." line and the framework notes no longer take room on the deck; the
    // algorithm is unchanged): about three more names fit, so n is raised to stay in the shortening regime (at the old n the row
    // now prints its whole sentence); the numbers are re-measured. Was: n 40, giant 44, DIV-03 at its first part. At n 40 the giant row's floor now outgrows PERF-06's before no name fits, so
    // DIV-03 is the row named first (the largest floor, the existing order); n 50 and giant 53 reach the case again, DIV-03 at 2 parts.
    const x = await slide({ n: 50, len: 56, div: true, con: true, edit: 3, giant: 53 });
    const k = x.card('PERF-06')!;
    assert.deepEqual(x.result.cutForms[k.key], { kind: 'name' });
    assert.equal(x.rowOf(k.key), `Fund quality${CONTINUED_C13}`);
    assert.deepEqual(x.result.cutForms[x.card('DIV-03')!.key], { kind: 'parts', count: 2 });
  });

  test('no input throws, every PERF-06 row is whole, the shortened list or the title row, and two builds give the same bytes', async () => {
    const cases: Case[] = [
      { n: 3, len: 120, div: true, con: true }, { n: 134, len: 120, div: true, con: true }, { n: 134, len: 30, div: true, noC13: true },
      { n: 60, len: 100, div: true }, { n: 40, len: 56, div: true, con: true, edit: 40 }, { n: 134, len: 100, div: true, con: true, edit: 25 },
      { n: 134, len: 56, div: true, con: true, edit: 3, giant: 60 }, { n: 22, len: 100, div: true, con: true, noC13: true, edit: 20 },
    ];
    for (const sc of cases) {
      const x = await slide(sc);
      const k = x.card('PERF-06')!;
      const f = x.result.cutForms[k.key];
      const row = x.rowOf(k.key);
      if (f?.kind === 'short') assert.equal(row, shortRow(f.names, sc.n, sc.len, sc.noC13 ? CONTINUED_NOT_IN_DECK : CONTINUED_C13), JSON.stringify(sc));
      else if (f?.kind === 'name') assert.equal(row, `Fund quality${CONTINUED_C13}`);
      else assert.ok(!row.includes('other funds') && row.includes(TAIL), JSON.stringify(sc));
      if (f?.kind === 'short') assert.ok(f.names >= 1 && f.others >= 2 && f.names + f.others === sc.n);
    }
    const a = await slide({ n: 22, len: 100, div: true });
    const b = await slide({ n: 22, len: 100, div: true });
    assert.deepEqual(a.bytes, b.bytes);
  });
});
