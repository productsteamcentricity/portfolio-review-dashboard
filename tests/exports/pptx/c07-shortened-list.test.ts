// covers: I-34 M5b E-132 U-61 AC-20
// W-104b: the owner's ruling 23 of 10 Dec 2026, "Shorten the list (Recommended)": when a lagging-funds finding (PERF-06, his
// switch-review sentence) names more funds than its Review Snapshot row (C-07) can hold, the row prints as many fund names
// as fit, then "and N other funds" and the rest of his sentence unchanged; the full list stays on the Observations slide.
// The Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): ticket check 8's W-104b
// amendments (K <= n - 2, so "N other funds" always has N >= 2; shortened only where the title row (D30) would otherwise
// print; edited rows and the watch sentence (D11) are not shortened) and D12 as re-thought for W-104b (a deck without the
// Observations slide, or whose Observations slide leaves the finding out, shortens the row too, with the note "(the full
// text is in section 3 of the review, not in this deck)"). Through the real PERF-06 rule, composer, view-model, C-07 and
// C-13 renderers and the frame builder (buildSelectedDeck), read back as zip/XML. Synthetic names only; every name holds
// ", " and " and ", so a list parsed from the sentence would miscount.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, fillTemplate, type AnyRule } from '../../../app/src/observations/framework.ts';
import { ADVICE_WORDS, APPROVED_ADVICE_EXCEPTIONS, composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_06, PERF_06_SWITCH_READINGS, PERF_06_SWITCH_TEXT } from '../../../app/src/observations/rules/perf-06.ts';
import { nameList } from '../../../app/src/observations/rules/shared.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit, type ObservationsVM } from '../../../app/src/views/observations-vm.ts';
import { C07_LAYOUT, c07Facts, c07Renderer, c07ShortenedSwitchText, c07SwitchFunds, CONTINUED_C13, CONTINUED_NOT_IN_DECK, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { c13Renderer } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { observationPointers } from '../../../app/src/exports/pptx/screen-deck.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildSelectedDeck, type ContentRenderer, type FrameBuild } from '../../../app/src/exports/pptx/frame-build.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, deckOf, lib, MARKER } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';

const NL = String.fromCharCode(10);
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
type Variant = '1Y+3Y' | '3Y+5Y' | '1Y+5Y' | '1Y+3Y+5Y' | '3Y';
const SWITCH: readonly Variant[] = ['1Y+3Y', '3Y+5Y', '1Y+5Y', '1Y+3Y+5Y'];
/** A synthetic fund name of exactly `len` characters (30 to 100) holding ", " and " and ". */
const nameOf = (i: number, len: number): string => {
  const s = `F${String(i + 1).padStart(3, '0')} A and B, Large Midcap Opportunities Fund Synthetic Growth Segment Synthetic Growth Segment Synthetic`.slice(0, len - 8);
  return `${s.endsWith(' ') ? `${s.slice(0, -1)}x` : s} Plan(G)`;
};
/** A fund lagging on exactly the readings of `v` (ahead on the others). */
const fundOf = (i: number, v: Variant, name: string) => ({
  key: `f-${i}`, name, category: 'Large & Mid Cap Fund', bench: BENCH,
  r1y: v.includes('1Y') ? 8 - i * 0.01 : 10 + i * 0.01, bm1y: 9.25,
  r3y: v.includes('3Y') ? 12 - i * 0.01 : 14 + i * 0.01, bm3y: 13.5,
  r5y: v.includes('5Y') ? 14 - i * 0.01 : 16 + i * 0.01, bm5y: 15.75,
});
function book(names: readonly string[], v: Variant): { c: Composition; rules: AnyRule[] } {
  const rules: AnyRule[] = [PERF_06];
  const metrics = { 'perf.byFund.vsBenchmark': val(names.map((n, i) => fundOf(i, v, n))) };
  return { c: composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), rules };
}
const perfCard = (vm: ObservationsVM): ObservationCard => vm.groups.flatMap((g) => g.items).find((k) => k.ruleId === 'PERF-06')!;
const dia = (k: ObservationCard) => k.parts.find((p) => p.label === 'Diagnosis')!.text;
/** The owner's sentence after the fund list for a reading set, filled from the approved template (not from C-07). */
const tailOf = (v: Exclude<Variant, '3Y'>) => fillTemplate(PERF_06_SWITCH_TEXT.replace('{fund_list}', ''), { lag_verb: 'lag', pronoun: 'they', warrant_verb: 'warrant', lag_readings: PERF_06_SWITCH_READINGS[v]! });
const textOf = (t: ReturnType<typeof fillTemplate>): string => { assert.ok('text' in t); return t.text; };

/** The full frame build: C-07 and, when `withC13`, the Observations slide, the pointers as screen-deck.ts computes them. */
async function frameDeck(c: Composition, rules: AnyRule[], withC13: boolean, edits: Record<string, ObservationEdit> = {}): Promise<{ deck: FrameBuild; slides: Slide[]; vm: ObservationsVM; leftOut: boolean }> {
  const vm = observationsVM(c, edits, rules);
  const p = observationPointers(vm, withC13, 'Family', '31 Oct 2026', cambria);
  const ids = ['C-07', ...(withC13 ? ['C-13'] : [])];
  const M = buildDeckManifest({ mode: 'RO', rendered: ids, data: Object.fromEntries(ids.map((i) => [i, { present: true }])) });
  const content: Record<string, ContentRenderer> = {
    'C-07': c07Renderer({
      vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, observationsInDeck: withC13,
      noObservations: withC13 ? null : 'it is not among the slides of this deck', ...(p.leftOut.size > 0 ? { c13LeftOut: p.leftOut } : {}),
    }, 'Family', '31 Oct 2026', cambria),
    ...(withC13 ? { 'C-13': c13Renderer(vm, 'Family', '31 Oct 2026', cambria) } : {}),
  };
  const r = await buildSelectedDeck(M, { scope: 'full' }, {
    title: 'Synthetic Family Portfolio review', logo: null, artwork: null, coverText: null, mode: 'preview', previewMarker: MARKER,
    disclaimer: { text: 'Synthetic approved disclaimer.', source: 'synthetic' }, content, now: NOW,
  }, lib);
  assert.equal(r.kind, 'deck');
  const deck = (r as { deck: FrameBuild }).deck;
  return { deck, slides: (await slideInventory(deck.bytes, lib.JSZip)).slides, vm, leftOut: p.leftOut.has(perfCard(vm).key) };
}
const c07Of = (slides: Slide[]) => slides.find((s) => s.shapes.some((o) => o.name === 'C-07 attention 1'))!;
const rowOf = (s: Slide) => s.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
const boxes = (s: Slide) => s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;

/** The row of a shortened list with its first k names (the expected text, built here from the fund names). */
const shortRow = (names: readonly string[], k: number, tail: string, note: string) => `Diagnosis: ${names.slice(0, k).join(', ')} and ${names.length - k} other funds${tail}${note}`;

describe('W-104b: the Review Snapshot shortens a long lagging-funds list (the owner\'s ruling 23)', () => {
  const seen = { short: 0, whole: 0, leftOut: 0, noC13: 0, others2: 0 };
  for (const v of SWITCH) {
    test(`every reading set (${v}): 5, 20, 28, 40, 80 and 134 funds at 30, 56 and 100 characters, with and without the Observations slide`, async () => {
      const tail = textOf(tailOf(v as Exclude<Variant, '3Y'>));
      assert.equal(tail, ` lag on ${PERF_06_SWITCH_READINGS[v]}, so they warrant a switch review rather than continued monitoring.`);
      const lines: string[] = [];
      for (const n of [5, 20, 28, 40, 80, 134]) {
        for (const len of [30, 56, 100]) {
          const names = Array.from({ length: n }, (_x, i) => nameOf(i, len));
          assert.ok(names.every((x) => x.length === len && x.includes(', ') && x.includes(' and ')));
          const { c, rules } = book(names, v);
          for (const withC13 of [true, false]) {
            const { slides, vm, leftOut } = await frameDeck(c, rules, withC13);
            const k = perfCard(vm);
            const full = dia(k);
            // the finding's sentence is the approved template: every name, then the owner's tail for this reading set
            assert.equal(full, `${nameList(names)}${tail}`);
            const note = withC13 && !leftOut ? CONTINUED_C13 : CONTINUED_NOT_IN_DECK;
            const s = c07Of(slides);
            const row = rowOf(s);
            assertContentArea(s);
            assert.ok(boxes(s) <= C07_LAYOUT.textBoxBudget, `${boxes(s)} text boxes`);
            assert.ok(!/1 other fund\b/.test(row), row.slice(-200));
            let form: string;
            if (row.startsWith(`Diagnosis: ${full}`)) {
              // the sentence fits: whole (with or without its Evidence), exactly as before this piece
              form = 'whole';
              assert.ok(row === `Diagnosis: ${full}${note}` || row.startsWith(`Diagnosis: ${full} Evidence: `), row.slice(-200));
              seen.whole++;
            } else {
              const K = Array.from({ length: Math.max(0, n - 2) }, (_x, i) => i + 1).find((q) => row === shortRow(names, q, tail, note));
              assert.ok(K !== undefined, `${v} ${n}x${len} ${withC13 ? 'C-13' : 'no C-13'}: not a shortened row: ${row.slice(0, 120)} ... ${row.slice(-200)}`);
              const N = n - K;
              assert.ok(K >= 1 && N >= 2 && K + N === n, `${K} + ${N}`);
              // the printed names are whole names of the finding, in its order; the rest of the sentence is the owner's, byte for byte
              const at = row.indexOf(` and ${N} other funds`);
              assert.equal(row.slice('Diagnosis: '.length, at), names.slice(0, K).join(', '));
              assert.equal(row.slice(at + ` and ${N} other funds`.length, row.length - note.length), tail);
              assert.ok(row.endsWith(`continued monitoring.${note}`));
              // the same text the approved template gives with {fund_list} alone replaced (ticket check 8, amendment 4)
              assert.equal(row, `Diagnosis: ${textOf(fillTemplate(PERF_06_SWITCH_TEXT, { lag_verb: 'lag', pronoun: 'they', warrant_verb: 'warrant', lag_readings: PERF_06_SWITCH_READINGS[v]!, fund_list: nameList([...names.slice(0, K), `${N} other funds`]) }))}${note}`);
              // no advice word outside the approved "switch review"
              assert.ok(!ADVICE_WORDS.test(row.replace('a switch review', '')), row.slice(-200));
              form = `short ${K}+${N}`;
              seen.short++;
              if (N === 2) seen.others2++;
            }
            if (withC13 && leftOut) seen.leftOut++;
            if (!withC13) seen.noC13++;
            // where the note says the full list is, it is: on the Observations slide, the sentence whole
            if (note === CONTINUED_C13) assert.ok(slides.some((x) => x.shapes.some((o) => o.name.startsWith('C-13 ') && o.text.includes(full))), 'the full list on the Observations slide');
            else if (withC13) assert.ok(!slides.some((x) => x.shapes.some((o) => o.name.startsWith('C-13 ') && o.text.includes(full))), 'left out of the Observations slide');
            if (withC13) lines.push(`${n}x${len}${leftOut ? ' (left out of C-13)' : ''}: ${form}`);
          }
        }
      }
      console.log(`# W-104b ${v}: ${lines.join('; ')}`);
    });
  }
  test('the matrix reached every situation (not vacuous)', () => {
    assert.ok(seen.short >= 4 * 8 && seen.whole >= 4 * 8 && seen.leftOut >= 4 && seen.noC13 > 0 && seen.others2 > 0, JSON.stringify(seen));
    console.log(`# W-104b matrix: ${JSON.stringify(seen)}`);
  });

  test('the fund names come from the finding\'s items, not the sentence: names holding ", ", " and " and "<&>" count right', async () => {
    const names = Array.from({ length: 60 }, (_x, i) => (i % 3 === 0 ? `Alpha, Beta and Gamma <&> Fund ${i + 1}, Regular and Direct Plan(G)` : nameOf(i, 56)));
    const { c, rules } = book(names, '1Y+3Y+5Y');
    const vm = observationsVM(c, {}, rules);
    const k = perfCard(vm);
    const o = c.shown.find((x) => x.observation.id === k.id)!.observation;
    const sw = c07SwitchFunds(k, o)!;
    assert.deepEqual(sw.names, names);
    // the count equals the finding's funds as its evidence keys give them (one key a fund)
    assert.equal(new Set(o.evidence.map((e) => e.metric.slice(0, e.metric.lastIndexOf('].') + 1))).size, 60);
    assert.equal(c07ShortenedSwitchText(sw, 3), `${names.slice(0, 3).join(', ')} and 57 other funds${textOf(tailOf('1Y+3Y+5Y'))}`);
    assert.throws(() => c07ShortenedSwitchText(sw, 59), /keeps 1 to 58 names/);
    assert.throws(() => c07ShortenedSwitchText(sw, 0), /keeps 1 to 58 names/);
    const { slides } = await frameDeck(c, rules, true);
    const row = rowOf(c07Of(slides));
    const K = Array.from({ length: 58 }, (_x, i) => i + 1).find((q) => row === shortRow(names, q, textOf(tailOf('1Y+3Y+5Y')), CONTINUED_C13));
    assert.ok(K !== undefined, row.slice(-200));
    // the approved exception is the template C-07 fills
    assert.ok(APPROVED_ADVICE_EXCEPTIONS.some((x) => x.ruleId === 'PERF-06' && x.template === PERF_06_SWITCH_TEXT));
  });

  test('not shortened: the watch sentence (D11), an analyst\'s edited text (TC-7 amendment 1), a card whose sentence is not the template', async () => {
    const names = Array.from({ length: 80 }, (_x, i) => nameOf(i, 56));
    // the watch sentence (one reading, "continued monitoring"): the title row as before
    const w = book(names, '3Y');
    const wv = observationsVM(w.c, {}, w.rules);
    const wk = perfCard(wv);
    assert.equal(wk.severity, 'watch');
    assert.equal(c07SwitchFunds(wk, w.c.shown.find((x) => x.observation.id === wk.id)!.observation), null);
    const wRows = c07Of((await frameDeck(w.c, w.rules, true)).slides).shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text.split(NL)[0]!);
    assert.ok(wRows.includes(`Fund quality${CONTINUED_C13}`) && !wRows.some((r) => r.includes('other funds')), wRows.join(' | '));
    // an edited row holding the whole generated sentence keeps W-104a's cut (whole sentences only, else the title row)
    const a = book(names, '1Y+3Y+5Y');
    const ak = perfCard(observationsVM(a.c, {}, a.rules));
    const edits = { [ak.key]: { key: ak.key, scopeKey: 'family', ruleId: ak.ruleId, fingerprint: ak.fingerprint, textGenerated: ak.text!, text: dia(ak), editedAt: '2026-12-11T01:00:00Z' } };
    const vmE = observationsVM(a.c, edits, a.rules);
    const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm: vmE, composition: a.c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES }, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' }));
    assert.deepEqual(result.cutForms[ak.key], { kind: 'name' });
    assert.equal(inv.slides[0]!.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0], `Fund quality${CONTINUED_C13}`);
    // not shortened when the items do not give the sentence's list, or the sentence is not the approved template filled
    const ao = a.c.shown.find((x) => x.observation.id === ak.id)!.observation;
    assert.notEqual(c07SwitchFunds(ak, ao), null);
    assert.equal(c07SwitchFunds(ak, { ...ao, evidence: ao.evidence.slice(3) }), null, 'a fund missing from the items');
    assert.equal(c07SwitchFunds(ak, { ...ao, evidence: [...ao.evidence.slice(3), ...ao.evidence.slice(0, 3)] }), null, 'the items in another order');
    const withDia = (t: (s: string) => string) => ({ ...ak, parts: ak.parts.map((p) => (p.label === 'Diagnosis' ? { ...p, text: t(p.text) } : p)) });
    assert.equal(c07SwitchFunds(withDia((s) => `${s} `), ao), null, 'text after the template');
    assert.equal(c07SwitchFunds(withDia((s) => s.split('all three readings, 1Y, 3Y and 5Y').join('both the 1Y and 3Y readings')), ao), null, 'readings of another set');
    assert.equal(c07SwitchFunds(withDia((s) => s.split('a switch review').join('a review')), ao), null, 'not the approved words');
    assert.equal(c07SwitchFunds({ ...ak, subject: 'behind on 1Y+3Y' }, ao), null, 'the subject names another set');
    // two funds: never shortened (K <= n - 2 leaves no K)
    const two = book(names.slice(0, 2), '1Y+3Y+5Y');
    const tk = perfCard(observationsVM(two.c, {}, two.rules));
    assert.equal(c07SwitchFunds(tk, two.c.shown.find((x) => x.observation.id === tk.id)!.observation), null);
  });
});
