// covers: E-121 U-59 U-61 AC-20
// W-119b: the rest of the Observations slide's continuation (C-13). The Moderator's decisions D31 (with its addition), D33
// (confirmed in Set 11: the pointer is fixed) and D34 under the owner's delegation of 10 Dec 2026 (he can overturn them):
// (A) an analyst's edited text longer than a slide continues at its sentences, cut by the ONE abbreviation-safe splitter
// shared with the Review Snapshot, and only without an accepted sentence end within a slide at the last whole word, marked
// " (continued)"; (B) the splitter's "!" / "?" residual; (C) PERF-07's evidence breaks between funds; (D) a finding C-13
// leaves out is not pointed to by C-07 or C-14; (E) the left-out reason's grammar and the continuation label (a proposal
// for the Moderator, c13ContinuationLabel). Through the real rules, composer, view-model, renderers and the frame builder,
// read back as zip/XML. Synthetic names only.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit, type ObservationsVM } from '../../../app/src/views/observations-vm.ts';
import { C13_CONTINUED_MARK, C13_LAYOUT, C13_TOO_LONG, c13ContinuationLabel, c13GeneratedUnits, c13LeftOutKeys, c13Renderer, renderC13, sentenceUnits } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { c07EditedUnits, c07Facts, c07Renderer, CONTINUED_C13, CONTINUED_NOT_IN_DECK } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { c14Renderer } from '../../../app/src/exports/pptx/components/C-14-swot.ts';
import { observationPointers } from '../../../app/src/exports/pptx/screen-deck.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildSelectedDeck, type ContentRenderer, type FrameBuild } from '../../../app/src/exports/pptx/frame-build.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckObservationsOf } from '../../../app/src/views/deck-picker-vm.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';

const NL = String.fromCharCode(10);
const BULLET = String.fromCharCode(0x2022);
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
const LONG = (i: number) => `F${String(i + 1).padStart(3, '0')} Large and Midcap Opportunities Fund-Regular Plan(G)`;
type Reading = 'all' | 'two' | 'one';
const fundOf = (i: number, r: Reading = 'all') => ({
  key: `f-${i}`, name: LONG(i), category: 'Large & Mid Cap Fund', bench: BENCH,
  r1y: 8 - i * 0.01, bm1y: 9.25, r3y: r === 'one' ? 14 + i * 0.01 : 12 - i * 0.01, bm3y: 13.5, r5y: r === 'all' ? 14 - i * 0.01 : 16 + i * 0.01, bm5y: 15.75,
});
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
function book(n: number, r: Reading = 'all'): { c: Composition; rules: AnyRule[] } {
  const rules: AnyRule[] = [PERF_06];
  const metrics = { 'perf.byFund.vsBenchmark': val(Array.from({ length: n }, (_x, i) => fundOf(i, r))) };
  return { c: composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), rules };
}
const cardOf = (vm: ObservationsVM, id: string): ObservationCard => vm.groups.flatMap((g) => g.items).find((k) => k.ruleId === id)!;
const editOf = (k: ObservationCard, text: string): Record<string, ObservationEdit> =>
  ({ [k.key]: { key: k.key, scopeKey: 'family', ruleId: k.ruleId, fingerprint: k.fingerprint, textGenerated: k.text!, text, editedAt: '2026-12-11T01:00:00Z' } });

const C13 = (s: Slide) => s.shapes.some((o) => o.name.startsWith('C-13 '));
const headingsOf = (s: Slide) => s.shapes.filter((o) => / heading$/.test(o.name) && o.name.startsWith('C-13 ')).map((o) => o.text);
// V-150a F2 / D140 (5): this file's one-driver slides keep their own limit of 5 text boxes (3 chrome + heading + bullets);
// C13_LAYOUT.textBoxBudget (10: all three drivers and a notes box) would not catch a stray sixth box here.
const ONE_DRIVER_BOXES = 5;
const notesOf = (s: Slide) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-13 notes').map((o) => o.text).join(' ');
const bulletsOf = (s: Slide) => s.shapes.filter((o) => / bullets$/.test(o.name)).map((o) => o.text).join(NL);
/** A slide's piece as printed: without the bullet mark and the data-quality line (the continuation label is kept). */
const printedOf = (s: Slide): string => bulletsOf(s).split(NL).filter((l) => !l.startsWith('Data quality:')).map((l) => (l.startsWith(`${BULLET} `) ? l.slice(2) : l)).join(' ');

async function frameDeck(c: Composition, rules: AnyRule[], edits: Record<string, ObservationEdit> = {}, withC14 = false): Promise<{ deck: FrameBuild; slides: Slide[]; vm: ObservationsVM }> {
  const vm = observationsVM(c, edits, rules);
  // the pointers exactly as screen-deck.ts computes them, once for the deck
  const p = observationPointers(vm, true, 'Family', '31 Oct 2026', cambria);
  const ids = ['C-07', 'C-13', ...(withC14 ? ['C-14'] : [])];
  const M = buildDeckManifest({ mode: 'RO', rendered: ids, data: Object.fromEntries(ids.map((i) => [i, { present: true }])) });
  const content: Record<string, ContentRenderer> = {
    'C-07': c07Renderer({ vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, noObservations: null, observationsInDeck: true, ...(p.leftOut.size > 0 ? { c13LeftOut: p.leftOut } : {}) }, 'Family', '31 Oct 2026', cambria),
    'C-13': c13Renderer(vm, 'Family', '31 Oct 2026', cambria),
    // C-14 needs one quadrant with a pointer to exist: a synthetic Opportunities pointer; PERF-06 (Threats, no SWOT wording
    // yet) is then named in the empty Threats box with where it is
    ...(withC14 ? { 'C-14': c14Renderer({ composition: { ...c, swot: { ...c.swot, O: { pointers: [{ observationId: 'synthetic', text: 'A synthetic opportunity pointer.' }], empty: false } } }, vm, rules: RULES, narrativeIds: p.narrativeIds, observationsInDeck: true }, 'Family', '31 Oct 2026', cambria) } : {}),
  };
  const r = await buildSelectedDeck(M, { scope: 'full' }, {
    title: 'Synthetic Family Portfolio review', logo: null, artwork: null, coverText: null, mode: 'preview', previewMarker: MARKER,
    disclaimer: { text: 'Synthetic approved disclaimer.', source: 'synthetic' }, content, now: NOW,
  }, lib);
  assert.equal(r.kind, 'deck');
  const deck = (r as { deck: FrameBuild }).deck;
  return { deck, slides: (await slideInventory(deck.bytes, lib.JSZip)).slides, vm };
}

/** An analyst's note of n sentences holding every hard case of the splitter (synthetic words). */
const NOTE = (n: number) => Array.from({ length: n }, (_x, i) => (i % 5 === 4
  ? `Is the 3.25% gap on fund ${i + 1} still open after the review?`
  : `Note ${i + 1}: the client moved Rs. 25 lakh into Alpha Fund Ltd. Direct plan, e.g. after the U.S. Treasury fell 2.5% on Yahoo! Finance data, and met A. Kumar about Rs. 2.5 Cr of holdings.`)).join(' ');

describe('W-119b A: an analyst\'s edited text longer than a slide continues; it never refuses the deck', () => {
  for (const n of [30, 80, 200]) {
    test(`an edit of ${n} sentences (Rs. 25 lakh, Fund Ltd., U.S., Yahoo! Finance, a question, a decimal) through the full frame build`, async () => {
      const { c, rules } = book(20);
      const k = cardOf(observationsVM(c, {}, rules), 'PERF-06');
      const text = NOTE(n);
      const units = sentenceUnits(text);
      assert.equal(units.length, n, 'one unit a sentence: no split inside one');
      const { deck, slides } = await frameDeck(c, rules, editOf(k, text));
      const at = deck.numbering.find((x) => x.id === 'C-13')!;
      const mine = slides.slice(at.first - 1, at.first - 1 + at.pages);
      assert.ok(mine.every(C13) && mine.length >= (n === 30 ? 1 : 2), `${mine.length}`);
      const pieces = mine.map(printedOf);
      // nothing lost, nothing twice, and every slide ends at an accepted sentence end (a unit boundary)
      assert.equal(pieces.join(' '), text);
      const ends = new Set(units.map((_u, i) => units.slice(0, i + 1).join(' ')));
      pieces.forEach((_p, i) => assert.ok(ends.has(pieces.slice(0, i + 1).join(' ')), `slide ${i + 1} ends inside a sentence: ${pieces[i]!.slice(-60)}`));
      for (const p of pieces) assert.ok(!p.endsWith(C13_CONTINUED_MARK));
      mine.forEach((s, i) => {
        assertContentArea(s); assertLint(s);
        assert.equal(headingsOf(s)[0], i === 0 ? 'What drives portfolio return?' : 'What drives portfolio return? (continued)');
        assert.ok(s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length <= ONE_DRIVER_BOXES, 'AC-20 budget');
      });
      if (n > 30) console.log(`# W-119b: ${n} sentences: ${mine.length} slides; first slide ends "${pieces[0]!.slice(-50)}"`);
    });
  }

  test('one run with no sentence end: 6,000 characters build whole on one slide (measured); 12,000 break at whole words, marked " (continued)"', async () => {
    const { c, rules } = book(20);
    const k = cardOf(observationsVM(c, {}, rules), 'PERF-06');
    const runOf = (len: number) => { let t = ''; for (let i = 0; t.length < len; i++) t += `${t ? ' ' : ''}word${i} of the analyst note without an end`; return t.slice(0, len).replace(/\s+\S*$/, ''); };
    const six = runOf(6000);
    const s6 = (await frameDeck(c, rules, editOf(k, six))).slides.filter(C13);
    assert.equal(s6.length, 1);
    assert.equal(printedOf(s6[0]!), six);
    const text = runOf(12000);
    assert.equal(sentenceUnits(text).length, 1);
    const { deck, slides } = await frameDeck(c, rules, editOf(k, text));
    const at = deck.numbering.find((x) => x.id === 'C-13')!;
    const mine = slides.slice(at.first - 1, at.first - 1 + at.pages);
    assert.ok(mine.length >= 2, `${mine.length}`);
    const pieces = mine.map(printedOf);
    pieces.forEach((p, i) => assert.equal(p.endsWith(C13_CONTINUED_MARK), i < pieces.length - 1, p.slice(-60)));
    const words = pieces.map((p) => (p.endsWith(C13_CONTINUED_MARK) ? p.slice(0, -C13_CONTINUED_MARK.length) : p));
    assert.equal(words.join(' '), text, 'whole words only: nothing lost, nothing twice');
    for (const s of mine) { assertContentArea(s); assertLint(s); }
    // a single "word" longer than a slide breaks at its last code point that fits
    const giant = 'x'.repeat(9000);
    const vm2 = observationsVM(c, editOf(k, giant), rules);
    const { inv } = await deckOf((pptx) => renderC13(pptx, vm2, opts));
    const p2 = inv.slides.map(printedOf).map((p) => (p.endsWith(C13_CONTINUED_MARK) ? p.slice(0, -C13_CONTINUED_MARK.length) : p));
    assert.ok(p2.length >= 2);
    assert.equal(p2.join(''), giant);
    for (const s of inv.slides) assertContentArea(s);
  });

  test('through the store (store.exportFrameDeck, the full deck): a 6,000-character edit and a 60-sentence edit on CON-01 of family-a', async () => {
    for (const kind of ['run', 'sentences'] as const) {
      const w = nodeWiring();
      const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
      const f = fixtureById('family-a');
      store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
      for (const [key, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: key as 'xirr', choice: v as never });
      store.dispatch({ type: 'accept' });
      store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
      acknowledgeAllCatalogue(store);
      const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
      assert.ok('vm' in o);
      const a = o.vm.groups.flatMap((g) => g.items).find((c) => c.ruleId === 'CON-01')!;
      let text = '';
      if (kind === 'run') { for (let i = 0; text.length < 6000; i++) text += `${text ? ' ' : ''}word${i} of the note on this house`; text = text.slice(0, 6000).replace(/\s+\S*$/, ''); }
      else text = NOTE(60);
      store.dispatch({ type: 'observation-edit', key: a.key, scopeKey: 'family', ruleId: a.ruleId, fingerprint: a.fingerprint, textGenerated: a.text!, text });
      tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
      const out = await store.exportFrameDeck({ kind: 'full' });
      assert.ok(out.kind === 'deck', JSON.stringify(out).slice(0, 300));
      const slides = (await slideInventory((w as NodeWiring).last.pptx!.bytes, lib.JSZip)).slides.filter(C13);
      assert.ok(slides.length >= 2, `${kind}: ${slides.length} Observations slides`);
      const all = slides.map(bulletsOf).join(NL);
      if (kind === 'run') assert.ok(all.includes(text.slice(0, 200)) && all.includes(text.slice(-200)), kind);
      else for (const u of sentenceUnits(text)) assert.equal(all.split(u).length - 1, 1, `${kind}: each sentence once`);
      for (const s of slides) assertContentArea(s);
    }
  });
});

describe('W-119b B: the shared splitter ("!" and "?" after a name; a number before a full stop)', () => {
  test('one implementation for C-07 and C-13; the residuals named by the reviews', () => {
    assert.equal(c07EditedUnits, sentenceUnits, 'C-07 re-exports the one splitter');
    assert.deepEqual(sentenceUnits('Data from Yahoo! Finance shows it. Which? Magazine agrees.'), ['Data from Yahoo! Finance shows it.', 'Which? Magazine agrees.']);
    assert.deepEqual(sentenceUnits('Is the review due? The fund lags. It is great! We keep it.'), ['Is the review due?', 'The fund lags.', 'It is great!', 'We keep it.']);
    assert.deepEqual(sentenceUnits('He paid Rs. 25. The next fund is Alpha.'), ['He paid Rs. 25.', 'The next fund is Alpha.']);
    assert.deepEqual(sentenceUnits('Moved Rs. 2.5 Cr into Beta Fund Ltd. Direct, e.g. after the U.S. Treasury fell; met A. Kumar. Done.'), ['Moved Rs. 2.5 Cr into Beta Fund Ltd. Direct, e.g. after the U.S. Treasury fell; met A. Kumar.', 'Done.']);
  });
});

describe('W-119b C: PERF-07 breaks between funds (one evidence group a named fund, as PERF-06)', () => {
  const PBENCH = 'Nifty 500 - TRI';
  // 90-character synthetic names: at 56 characters 40 named funds still fit one slide (measured), at 90 they do not
  const name = (i: number) => `P${String(i + 1).padStart(2, '0')} Flexi Cap Opportunities and Special Situations Fund-Regular Plan Growth Option`.padEnd(90, 'x');
  // 20 heavier funds 3 pp behind the benchmark and 20 lighter funds 3 pp ahead: 40 named funds in one category
  const pfunds = Array.from({ length: 40 }, (_x, i) => ({ key: `p-${i}`, name: name(i), category: 'Flexi Cap Fund', bench: PBENCH, r3y: i < 20 ? 9 - i * 0.01 : 15 + i * 0.01, bm3y: 12, pct: i < 20 ? 4 : 1 }));
  const compose7 = (): Composition => {
    const rules: AnyRule[] = [PERF_07];
    const metrics = { 'perf.byFund': figure(pfunds.map(({ pct: _p, ...f }) => f)), 'quants.fundShare': figure(pfunds.map((f) => ({ key: f.key, pct: f.pct }))) };
    return composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules);
  };
  test('40 named funds: groups = 40, the text whole, every fund\'s line on one slide, slides cut only between funds', async () => {
    const vm = observationsVM(compose7(), {}, [PERF_07]);
    const k = cardOf(vm, 'PERF-07');
    assert.ok(k && k.text, 'PERF-07 prints');
    assert.equal(k.evidenceGroups?.length, 40);
    assert.ok(c13GeneratedUnits(k).filter((u) => u.kind === 'group').length === 40);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.ok(result.pages >= 2, `${result.pages}`);
    const label = c13ContinuationLabel(k);
    // D43 (fix round 1, B1): a phrase true of both sides, never "Lag" in front of the funds that beat the benchmark
    assert.equal(label, 'The same benchmark');
    const pieces = inv.slides.map(printedOf).map((p, i) => (i === 0 ? p : p.replace(`${label} (continued): `, '')));
    assert.equal(pieces.join(' '), k.text);
    for (const p of pieces.slice(0, -1)) assert.ok(p.endsWith(';'), p.slice(-60));
    for (let i = 0; i < 40; i++) assert.equal(pieces.filter((p) => p.includes(`${name(i)} 3Y:`)).length, 1, `P${i + 1}`);
    for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
    // the second slide starts among the "ahead" funds: it opens with the new label and no "Lag" before its first fund line
    const second = inv.slides.map(printedOf)[1]!;
    assert.ok(second.startsWith('The same benchmark (continued): P'), second.slice(0, 80));
    const firstLine = second.slice(0, second.indexOf('; '));
    assert.ok(/ ahead$/.test(firstLine), firstLine);
    assert.ok(!/\blag/i.test(second.slice(0, second.indexOf(' P'))), 'no "Lag" before the first fund line');
    // RB: the same label ("beat comfortably: ...")
    assert.equal(c13ContinuationLabel({ parts: [{ label: 'Diagnosis', text: 'A and B lag the same benchmark that C beat comfortably: the better Flexi Cap Fund managers are carrying the smaller cheques.' }] }), 'The same benchmark');
    console.log(`# W-119b: PERF-07 40 funds: ${result.pages} slides; slide 2 starts "${inv.slides.map(printedOf)[1]!.slice(0, 90)}"`);
  });
});

describe('W-119b D: a finding C-13 leaves out (D33) is not pointed to by C-07 or C-14', () => {
  test('134 long-named funds: the exact C-13 line, the exact C-07 row, and C-14 without the pointer [W-115a1: now 137]', async () => {
    // W-115a1 re-pin (D103 E6: no "Data quality: OK." line under the bullet): the owner's sentence of 134 to 136 funds now fits
    // an empty slide; 137 funds is the first book it does not (the same case: left out, counted, not pointed to)
    const { c, rules } = book(137);
    const vm = observationsVM(c, {}, rules);
    const k = cardOf(vm, 'PERF-06');
    assert.deepEqual([...c13LeftOutKeys(vm, 'Family', '31 Oct 2026', cambria)], [k.key]);
    const p = observationPointers(vm, true, 'Family', '31 Oct 2026', cambria);
    assert.ok(!p.narrativeIds.has(k.id));
    const { slides, deck } = await frameDeck(c, rules, {}, true);
    const at = deck.numbering.find((x) => x.id === 'C-13')!;
    assert.equal(at.pages, 1);
    const c13 = [slides[at.first - 1]!];
    // W-115a1 re-pin (D106: no rule id in the count)
    // W-115d1a re-pin (the Moderator's decision D151 under the owner's delegation of 10 Dec 2026; ticket check 27 amendment 2): C-13's count ends "its full text is not in this deck"
    assert.ok(notesOf(c13[0]!).includes('1 finding is left out of this slide: 1 with its text longer than one slide; its full text is not in this deck.'), notesOf(c13[0]!));
    const c07 = slides.find((s) => s.shapes.some((o) => o.name === 'C-07 attention 1'))!;
    const row = c07.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
    // W-104b (the owner's ruling 23; the Moderator's decision D12 as re-thought): the fund list shortened, with the note
    // that is true for this deck (the Observations slide leaves the finding out); was "Fund quality" and the note (D30)
    assert.match(row, /^Diagnosis: F001 .* and \d+ other funds lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than continued monitoring\. \(the full text is not in this deck\)$/);
    assert.ok(row.endsWith(CONTINUED_NOT_IN_DECK));
    assert.ok(!c07.xml.includes(CONTINUED_C13.trim()), 'no pointer to the Observations slide on C-07');
    const c14 = slides.find((s) => s.shapes.some((o) => o.name.startsWith('C-14 ')));
    const threats = c14!.shapes.find((o) => o.name === 'C-14 T pointers')!.text;
    // W-115a2 (ticket row E9; D109: no screen section on a client slide; the rule id and the mark dropped): was "1 fired
    // observation belongs here (PERF-06); its SWOT wording is not written yet (default awaiting the owner). It is listed in
    // section 3 of the screen."
    // fix round (D140 (1)): this test's own deck builder passes no Snapshot ids to C-14, so where PERF-06 is printed is not
    // known to C-14: no where-sentence (the store's deck passes them: tests/workflows/w-115a2-c14-where.test.ts)
    assert.equal(threats, '1 finding belongs here.');
    const c14Text = threats;
    console.log(`# W-119b D: C-07 row "${row}"; C-14 "${c14Text.slice(0, 600)}"`);
    // the deck below the threshold points to the Observations slide as before
    const below = book(28);
    const vmB = observationsVM(below.c, {}, below.rules);
    assert.equal(c13LeftOutKeys(vmB, 'Family', '31 Oct 2026', cambria).size, 0);
    const b = await frameDeck(below.c, below.rules, {}, true);
    const rowB = b.slides.find((s) => s.shapes.some((o) => o.name === 'C-07 attention 1'))!.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
    assert.ok(rowB.endsWith(CONTINUED_C13), rowB.slice(-100));
    const tB = b.slides.find((s) => s.shapes.some((o) => o.name === 'C-14 T pointers'))!.shapes.find((o) => o.name === 'C-14 T pointers')!.text;
    assert.ok(tB.endsWith('It is on the Observations slide.'), tB);
  });
});

describe('W-119b E: the left-out line and the continuation label', () => {
  test('the left-out reason reads in the frame of the slide\'s left-out sentences', () => {
    assert.equal(C13_TOO_LONG, 'its text longer than one slide');
  });
  test('the continuation label per finding type, from the finding\'s own sentence (a proposal for the Moderator)', async () => {
    const seen: string[] = [];
    for (const [r, want] of [['all', 'Lag on all three readings, 1Y, 3Y and 5Y'], ['two', 'Lag on both the 1Y and 3Y readings'], ['one', 'Lag on the 1Y reading only']] as const) {
      const vm = observationsVM(book(28, r).c, {}, [PERF_06]);
      const k = cardOf(vm, 'PERF-06');
      assert.equal(c13ContinuationLabel(k), want);
      const { inv } = await deckOf((pptx) => renderC13(pptx, vm, opts));
      assert.ok(inv.slides.length >= 2);
      for (const s of inv.slides.slice(1)) assert.ok(printedOf(s).startsWith(`${want} (continued): F`), printedOf(s).slice(0, 80));
      seen.push(printedOf(inv.slides[1]!).slice(0, 70));
    }
    console.log(`# W-119b E: ${seen.join(' | ')}`);
    assert.equal(c13ContinuationLabel({ parts: [{ label: 'Diagnosis', text: 'Alpha AMC holds 31.00% of the book.' }] }), null);
  });
});
