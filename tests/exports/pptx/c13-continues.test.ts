// covers: E-121 U-59 U-61 AC-20
// W-119a: the Observations slide (C-13) continues a long GENERATED finding on the following slides instead of refusing the
// deck. The Moderator's decisions D26, D33 and D34 under the owner's delegation of 10 Dec 2026 (he can overturn them), with
// ticket check 12's amendments for W-119a: the cut is made only between whole units (a sentence, or one fund's readings in
// PERF-06's list of figure lines); a later piece sits under the driver heading marked "(continued)", with no rule id, no
// bullet mark and no data-quality line; the slide title carries "(n/N)"; a finding whose sentence (or one line) is longer
// than a slide is left out with "its text is longer than one slide", decided before paging. Through the real PERF-06 rule,
// composer, view-model, C-13 renderer and the frame builder (buildSelectedDeck), read back as zip/XML. Synthetic names only:
// 56 characters ("F01x Large and Midcap Opportunities Fund-Regular Plan(G)"), the benchmark 51.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM, type ObservationCard, type ObservationEdit, type ObservationsVM } from '../../../app/src/views/observations-vm.ts';
import { C13_LAYOUT, C13_TOO_LONG, c13GeneratedUnits, c13Renderer, renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { c07Facts, c07Renderer, CONTINUED_C13 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildSelectedDeck, type FrameBuild } from '../../../app/src/exports/pptx/frame-build.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';

const NL = String.fromCharCode(10);
const BULLET = String.fromCharCode(0x2022);
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
const LONG = (i: number) => `F${String(i + 1).padStart(2, '0')}x Large and Midcap Opportunities Fund-Regular Plan(G)`;
type Reading = 'all' | 'one';
/** A fund lagging on all three readings ('all'), or on the 1Y reading only ('one': a watch finding). */
const fundOf = (i: number, name = LONG(i), r: Reading = 'all') => ({
  key: `f-${i}`, name, category: 'Large & Mid Cap Fund', bench: BENCH,
  r1y: 8 - i * 0.01, bm1y: 9.25, r3y: r === 'all' ? 12 - i * 0.01 : 14 + i * 0.01, bm3y: 13.5, r5y: r === 'all' ? 14 - i * 0.01 : 16 + i * 0.01, bm5y: 15.75,
});
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const pair = (passiveB = false) => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct: 41.2, commonCompanies: 20 }]),
  'overlap.funds': figure([{ index: 0, sourceKey: 'scheme-a', label: PAPA, weightPct: 15, passive: false }, { index: 1, sourceKey: 'scheme-b', label: QUEBEC, weightPct: 10, passive: passiveB }]),
});

function book(funds: ReturnType<typeof fundOf>[], div: ReturnType<typeof pair> | null = null): { c: Composition; rules: AnyRule[] } {
  const rules: AnyRule[] = [PERF_06, ...(div ? [DIV_03] : [])];
  const metrics = { 'perf.byFund.vsBenchmark': val(funds), ...(div ?? {}) };
  return { c: composeRun(evaluateRules(rules, { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), rules };
}
const funds = (n: number, name: (i: number) => string = LONG, r: Reading = 'all') => Array.from({ length: n }, (_x, i) => fundOf(i, name(i), r));
const perfCard = (vm: ObservationsVM): ObservationCard => vm.groups.flatMap((g) => g.items).find((k) => k.ruleId === 'PERF-06')!;

const C13 = (s: Slide) => s.shapes.some((o) => o.name.startsWith('C-13 '));
const titleOf = (s: Slide) => s.shapes.find((o) => o.name === 'chrome title')!.text;
const headingsOf = (s: Slide) => s.shapes.filter((o) => / heading$/.test(o.name) && o.name.startsWith('C-13 ')).map((o) => o.text);
const notesOf = (s: Slide) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-13 notes').map((o) => o.text).join(' ');
/** The finding's text on one slide: the paragraphs of the bullets boxes without the data-quality line and the bullet mark. */
const pieceOf = (s: Slide): string => s.shapes.filter((o) => / bullets$/.test(o.name)).flatMap((o) => o.text.split(NL))
  .filter((l) => !l.startsWith('Data quality:')).map((l) => (l.startsWith(`${BULLET} `) ? l.slice(2) : l.replace(/^.*? \(continued\): /, ''))).join(' ');
/** W-119b: the continuation label of a later piece (c13ContinuationLabel, the proposal for the Moderator), or null. */
const labelOf = (s: Slide): string | null => {
  const t = s.shapes.filter((o) => / bullets$/.test(o.name)).map((o) => o.text).join(NL);
  return t.startsWith(`${BULLET} `) ? null : (/^(.*?) \(continued\): /.exec(t)?.[1] ?? null);
};

/** The frame builder's full deck with the real C-07 and C-13 renderers (as screen-deck.ts wires them). */
async function frameDeck(c: Composition, rules: AnyRule[], edits: Record<string, ObservationEdit> = {}): Promise<{ deck: FrameBuild; slides: Slide[]; vm: ObservationsVM }> {
  const vm = observationsVM(c, edits, rules);
  const M = buildDeckManifest({ mode: 'RO', rendered: ['C-07', 'C-13'], data: { 'C-07': { present: true }, 'C-13': { present: true } } });
  const content = {
    'C-07': c07Renderer({ vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES, noObservations: null, observationsInDeck: true }, 'Family', '31 Oct 2026', cambria),
    'C-13': c13Renderer(vm, 'Family', '31 Oct 2026', cambria),
  };
  const r = await buildSelectedDeck(M, { scope: 'full' }, {
    title: 'Synthetic Family Portfolio review', logo: null, artwork: null, coverText: null, mode: 'preview', previewMarker: MARKER,
    disclaimer: { text: 'Synthetic approved disclaimer.', source: 'synthetic' }, content, now: NOW,
  }, lib);
  assert.equal(r.kind, 'deck');
  const deck = (r as { deck: FrameBuild }).deck;
  return { deck, slides: (await slideInventory(deck.bytes, lib.JSZip)).slides, vm };
}

/** The hand-worked split (ticket check 12 amendment 8, recomputed without the drafter's prefix): first and last fund a slide. */
const HAND: Record<number, [number, number][]> = {
  14: [[1, 14]],
  // W-115a1 re-pin (D103 E6: no "Data quality: OK." line under an OK bullet): 15 funds now fit one slide; 16 split as 15 did
  15: [[1, 15]],
  16: [[1, 15], [16, 16]],
  28: [[1, 13], [14, 28]],
  60: [[1, 9], [10, 26], [27, 43], [44, 60]],
};

describe('W-119a: C-13 continues a long generated finding on the following slides', () => {
  for (const n of [14, 15, 16, 28, 60]) {
    test(`${n} long-named funds on all three readings, through the full frame build: ${HAND[n]!.length} Observations slide(s), cut between funds, nothing lost`, async () => {
      const { c, rules } = book(funds(n));
      const { deck, slides, vm } = await frameDeck(c, rules);
      const card = perfCard(vm);
      assert.equal(card.evidenceGroups?.length, n, 'one evidence group a fund');
      const at = deck.numbering.find((x) => x.id === 'C-13')!;
      assert.equal(at.pages, HAND[n]!.length);
      // numbering: the frame's count is the slides produced; C-13's slides are the ones numbered for it
      assert.equal(deck.slides, slides.length);
      assert.equal(deck.numbering.reduce((a, x) => a + x.pages, 0), slides.length);
      const mine = slides.slice(at.first - 1, at.first - 1 + at.pages);
      assert.ok(mine.every(C13) && !slides.filter((s) => !mine.includes(s)).some(C13), 'C-13 slides are exactly the numbered ones');
      const k = mine.length;
      mine.forEach((s, i) => {
        assert.ok(s.xml.includes(MARKER), 'marker on every slide');
        assertContentArea(s);
        assertLint(s);
        assert.equal(titleOf(s), k === 1 ? 'OBSERVATIONS' : `OBSERVATIONS (${i + 1}/${k})`);
        assert.deepEqual(headingsOf(s), [i === 0 ? 'What drives portfolio return?' : 'What drives portfolio return? (continued)']);
        assert.ok(notesOf(s).startsWith('Family. Portfolio as on 31 Oct 2026.'), notesOf(s));
        const bullets = s.shapes.filter((o) => / bullets$/.test(o.name)).map((o) => o.text).join(NL);
        // piece 1: bullet mark and the data-quality line; a later piece: neither, and no rule id
        assert.equal(bullets.startsWith(`${BULLET} `), i === 0);
        // W-115a1 re-pin (D103 E6): an OK finding prints no data-quality line on any piece (was: on piece 1)
        assert.equal(bullets.includes('Data quality:'), false);
        assert.ok(!bullets.includes('PERF-06'), 'no rule id on the slide text');
        // W-119b: a later piece opens with the label taken from the finding's own sentence (changed pin: W-119a had none)
        assert.equal(labelOf(s), i === 0 ? null : 'Lag on all three readings, 1Y, 3Y and 5Y');
        // each piece ends a fund's block (";") or the finding (".")
        assert.ok(i < k - 1 ? pieceOf(s).endsWith(';') : pieceOf(s).endsWith('.'), pieceOf(s).slice(-80));
      });
      // nothing lost, nothing twice: the pieces joined with one space are the finding's text, byte for byte
      assert.equal(mine.map(pieceOf).join(' '), card.text);
      // the owner's sentence whole, once, on the first slide
      const diagnosis = card.parts.find((p) => p.label === 'Diagnosis')!.text;
      assert.ok(pieceOf(mine[0]!).startsWith(diagnosis));
      assert.equal(mine.map(pieceOf).join(' ').split(diagnosis).length - 1, 1);
      // every fund's readings on one slide; the hand-worked fund ranges
      for (let i = 0; i < n; i++) {
        const lines = mine.map((s) => (pieceOf(s).match(new RegExp(`${LONG(i).replace(/[()]/g, '\\$&')} [135]Y:`, 'g')) ?? []).length);
        assert.equal(lines.filter((x) => x > 0).length, 1, `F${i + 1}: all its readings on one slide (${lines.join(',')})`);
        assert.equal(lines.reduce((a, b) => a + b, 0), 3);
      }
      const range = mine.map((s) => {
        const ids = [...pieceOf(s).matchAll(/F(\d\d)x [^;]*? 1Y:/g)].map((m) => Number(m[1]));
        return [ids[0], ids[ids.length - 1]];
      });
      assert.deepEqual(range, HAND[n]);
      // C-07's row of this finding: when cut, its "(continued on the Observations slide)" points at slides that hold the rest
      const c07 = slides.find((s) => s.shapes.some((o) => o.name === 'C-07 attention 1'))!;
      const row = c07.shapes.find((o) => o.name === 'C-07 attention 1')!.text.split(NL)[0]!;
      if (n >= 28) assert.ok(row.endsWith(CONTINUED_C13), row.slice(-120));
    });
  }

  test('renderC13 alone: 14 funds print whole as today (one bullet, the text as composed); 15 split; pieces and printed [W-115a1: 15 whole, 16 split]', async () => {
    // W-115a1 re-pin (D103 E6): 15 funds now fit one slide, 16 split
    for (const [n, pages] of [[14, 1], [15, 1], [16, 2], [28, 2], [60, 4]] as const) {
      const vm = observationsVM(book(funds(n)).c, {}, [PERF_06]);
      const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
      const key = perfCard(vm).key;
      assert.equal(result.pages, pages);
      assert.deepEqual(result.printed, Array.from({ length: pages }, () => [key]));
      assert.deepEqual(result.pieces, { [key]: pages });
      assert.deepEqual(result.leftOut, []);
      if (n === 14) assert.equal(inv.slides[0]!.shapes.find((o) => o.name === 'C-13 return bullets')!.text.split(NL)[0], `${BULLET} ${perfCard(vm).text}`);
    }
  });

  test('every continuation slide keeps C-13\'s declared text-box budget (W-109a, counted as AC-20 counts: every shape with text)', async () => {
    const boxes = (s: Slide) => s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
    for (const n of [14, 15, 28, 60, 140]) {
      const { inv } = await deckOf((pptx) => renderC13(pptx, observationsVM(book(funds(n)).c, {}, [PERF_06]), opts));
      // V-150a F2 / D140 (5): this one-driver slide keeps its own limit of 5 (3 chrome + heading + bullets); the slide's budget
      // C13_LAYOUT.textBoxBudget is 10 (all three drivers and a notes box), which would not catch a stray sixth box here
      const ONE_DRIVER_BOXES = 5;
      assert.ok(ONE_DRIVER_BOXES <= C13_LAYOUT.textBoxBudget);
      for (const s of inv.slides) assert.ok(boxes(s) <= ONE_DRIVER_BOXES, `${n} funds, slide ${s.index}: ${boxes(s)} > ${ONE_DRIVER_BOXES}`);
      // a continuation slide: one heading and one bullets box of C-13, as a one-page slide
      for (const s of inv.slides.slice(1)) assert.equal(s.shapes.filter((o) => /^C-13 \w+ (heading|bullets)$/.test(o.name)).length, 2);
    }
  });

  test('a watch finding (one reading) at 28 funds: evidence first, the sentence whole on the LAST slide with at least one fund', async () => {
    const vm = observationsVM(book(funds(28, LONG, 'one')).c, {}, [PERF_06]);
    const card = perfCard(vm);
    assert.ok(!card.parts.some((p) => p.label === 'Diagnosis'), 'a watch finding has no diagnosis');
    const sentence = card.parts.find((p) => p.label === 'Implication')!.text;
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.ok(result.pages >= 2, `${result.pages}`);
    const texts = inv.slides.map(pieceOf);
    assert.equal(texts.join(' '), card.text);
    const last = texts[texts.length - 1]!;
    assert.ok(last.endsWith(sentence), last.slice(-200));
    assert.ok(/ 1Y: /.test(last.slice(0, -sentence.length)), 'the last slide carries at least one fund with the sentence');
    assert.equal(texts.join(' ').split(sentence).length - 1, 1);
    for (const t of texts.slice(0, -1)) assert.ok(t.endsWith(';'), t.slice(-80));
  });

  test('30-character names, 28 funds: 2 slides (the diagnosis with F01 to F17, then F18 to F28)', async () => {
    const short = (i: number) => `F${String(i + 1).padStart(2, '0')}x Midcap Opportunities Fund`.padEnd(30, 'x');
    assert.equal(short(0).length, 30);
    const vm = observationsVM(book(funds(28, short)).c, {}, [PERF_06]);
    const { inv } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    const range = inv.slides.map(pieceOf).map((t) => { const ids = [...t.matchAll(/F(\d\d)x [^;]*? 1Y:/g)].map((m) => Number(m[1])); return [ids[0], ids[ids.length - 1]]; });
    assert.equal(inv.slides.map(pieceOf).join(' '), perfCard(vm).text);
    assert.equal(range.length, 2);
    assert.equal(range[0]![0], 1);
    assert.equal(range[1]![1], 28);
    assert.equal(range[1]![0], range[0]![1]! + 1);
  });

  test('D33: the owner\'s sentence alone longer than a slide (140 funds): left out, counted, no throw; a notes-only slide; through the frame too', async () => {
    const { c, rules } = book(funds(140));
    const vm = observationsVM(c, {}, rules);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.equal(result.pages, 1);
    assert.deepEqual(result.leftOut, [{ ruleId: 'PERF-06', reason: C13_TOO_LONG }]);
    // W-119b (financial review N2; changed pin): the reason fits leftOutSentence's frame "<n> with <reason>"
    assert.equal(C13_TOO_LONG, 'its text longer than one slide');
    const s = inv.slides[0]!;
    // W-115a1 re-pin (D106: no rule id in the count)
    // W-115d1a re-pin (the Moderator's decision D151 under the owner's delegation of 10 Dec 2026; ticket check 27 amendment 2): C-13's count ends "its full text is not in this deck"
    assert.ok(notesOf(s).includes('1 observation is left out of this slide: 1 with its text longer than one slide; its full text is not in this deck.'), notesOf(s));
    assert.deepEqual(headingsOf(s), []);
    assert.equal(s.shapes.filter((o) => / bullets$/.test(o.name)).length, 0);
    assert.ok(!s.xml.includes(perfCard(vm).parts.find((p) => p.label === 'Diagnosis')!.text.slice(0, 200)), 'the sentence is never printed in part');
    const f = await frameDeck(c, rules);
    assert.equal(f.deck.numbering.find((x) => x.id === 'C-13')!.pages, 1);
  });

  test('a fund block taller than a slide (3,200-character synthetic name) breaks at its own lines; a line longer than a slide is left out', async () => {
    // measured (cambria, 9 pt, 924 pt): with 2,500- and 2,600-character names each fund's block of three lines still fits an
    // empty slide alone (one fund a slide); with 3,200 characters it does not, so it breaks between its own lines (ticket
    // check 12 amendment 4; the Moderator's decision D34 confirmed in Set 11)
    const huge = (i: number) => `F${String(i + 1).padStart(2, '0')}x ${'Synthetic Opportunities '.repeat(140)}Fund`.slice(0, 3200);
    const vm = observationsVM(book(funds(2, huge)).c, {}, [PERF_06]);
    const card = perfCard(vm);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.deepEqual(result.leftOut, []);
    assert.ok(result.pages >= 2, `${result.pages}`);
    const texts = inv.slides.map(pieceOf);
    assert.equal(texts.join(' '), card.text);
    const lines = card.evidenceGroups!.flat();
    // every cut is at the end of a whole line (";" or the final "."), never inside one
    for (const t of texts.slice(0, -1)) assert.ok(/[.;]$/.test(t), t.slice(-60));
    for (const l of lines) assert.equal(texts.filter((t) => t.includes(l)).length, 1, 'each line whole on one slide');
    assert.ok(card.evidenceGroups!.some((g) => new Set(g.map((l) => texts.findIndex((t) => t.includes(l)))).size > 1), 'a fund\'s block taller than a slide breaks at its own lines');
    for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
    // a single line longer than a slide: the finding is left out with D33's reason (its sentence would be too)
    const giant = (i: number) => `F${String(i + 1).padStart(2, '0')}x ${'Synthetic Opportunities '.repeat(400)}Fund`;
    const vm2 = observationsVM(book(funds(1, giant)).c, {}, [PERF_06]);
    const r2 = await deckOf((pptx) => renderC13(pptx, vm2, opts));
    assert.deepEqual(r2.result.leftOut, [{ ruleId: 'PERF-06', reason: C13_TOO_LONG }]);
  });

  test('hostile names ("<b>", "=", a name holding "; " and ". ") do not move a cut point: one unit a fund, the text whole', async () => {
    const hostile = (i: number) => `=F${String(i + 1).padStart(2, '0')}x <b>Large; Midcap. Opportunities Fund-Regular Plan(G)`;
    const vm = observationsVM(book(funds(28, hostile)).c, {}, [PERF_06]);
    const card = perfCard(vm);
    const units = c13GeneratedUnits(card);
    assert.equal(units.filter((u) => u.kind === 'group').length, 28);
    assert.equal(units.map((u) => u.text).join(' '), card.text);
    const { inv } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    const texts = inv.slides.map(pieceOf);
    assert.equal(texts.join(' '), card.text);
    for (let i = 0; i < 28; i++) {
      assert.equal(texts.filter((t) => t.includes(`${hostile(i)} 1Y:`) || t.includes(`${hostile(i)} 3Y:`) || t.includes(`${hostile(i)} 5Y:`)).length, 1, `F${i + 1} on one slide`);
    }
  });

  test('units: CON-02\'s sentence across Diagnosis and Implication is one unit; a card without groups keeps its labelled parts', () => {
    const con02 = {
      parts: [{ label: 'Diagnosis' as const, text: 'Alpha AMC holds 19.00% of the mutual fund book,' }, { label: 'Implication' as const, text: 'so new money is better directed to other houses.' }],
      text: 'Alpha AMC holds 19.00% of the mutual fund book, so new money is better directed to other houses.',
    };
    assert.deepEqual(c13GeneratedUnits(con02).map((u) => u.text), [con02.text]);
    const plain = {
      parts: [{ label: 'Evidence' as const, text: 'A is 1.00%; B is 2.00%.' }, { label: 'Diagnosis' as const, text: 'One sentence.' }, { label: 'Implication' as const, text: 'Another one.' }],
      text: 'One sentence. A is 1.00%; B is 2.00%. Another one.',
    };
    // no evidenceGroups (absent behaves as null): the part is one unit, never split at "; "
    assert.deepEqual(c13GeneratedUnits(plain).map((u) => u.text), ['One sentence.', 'A is 1.00%; B is 2.00%.', 'Another one.']);
    assert.deepEqual(c13GeneratedUnits({ ...plain, evidenceGroups: null }).map((u) => u.text), ['One sentence.', 'A is 1.00%; B is 2.00%.', 'Another one.']);
    assert.deepEqual(c13GeneratedUnits({ ...plain, evidenceGroups: [['A is 1.00%'], ['B is 2.00%']] }).map((u) => u.text), ['One sentence.', 'A is 1.00%;', 'B is 2.00%.', 'Another one.']);
    // groups that do not give the part exactly are not used
    assert.deepEqual(c13GeneratedUnits({ ...plain, evidenceGroups: [['A is 1.00%']] }).map((u) => u.text), ['One sentence.', 'A is 1.00%; B is 2.00%.', 'Another one.']);
    // a text the parts do not give: one unit, never split at a guessed sentence end
    assert.deepEqual(c13GeneratedUnits({ ...plain, text: 'Something else. Entirely.' }).map((u) => u.text), ['Something else. Entirely.']);
  });

  test('a stale edit set aside, a DIV-03 passive pair with a withheld part, beside a split finding: each note once; the set-aside on piece 1\'s page', async () => {
    const { c, rules } = book(funds(28), pair(true));
    const card0 = perfCard(observationsVM(c, {}, rules));
    const stale: ObservationEdit = { key: card0.key, scopeKey: 'family', ruleId: 'PERF-06', fingerprint: 'an-old-fingerprint', textGenerated: card0.text!, text: 'An edit made on figures that have changed since.', editedAt: '2026-12-10T10:00:00Z' };
    const vm = observationsVM(c, { [card0.key]: stale }, rules);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    const key = perfCard(vm).key;
    const perfPages = result.printed.flatMap((p, i) => (p.includes(key) ? [i] : []));
    assert.equal(perfPages.length, 2);
    // W-115a1 re-pin (D106 R1): the set-aside sentence without rule id, subject or mark
    const aside = inv.slides.map((s) => notesOf(s).split('1 analyst edit was set aside: evidence changed; the generated text is printed.').length - 1);
    assert.equal(aside.reduce((a, b) => a + b, 0), 1, aside.join(','));
    assert.equal(aside[perfPages[0]!], 1);
    const dq = inv.slides.map((s) => s.shapes.filter((o) => / bullets$/.test(o.name)).map((o) => o.text).join(NL).split(`Data quality: ${perfCard(vm).status}.`).length - 1);
    const div = vm.groups.flatMap((g) => g.items).find((k) => k.ruleId === 'DIV-03');
    // W-115a1 re-pin (D103 E6): OK findings print no data-quality line on the deck (was 2 or 1); D106 R2: the withheld sentence names no rule
    assert.equal(perfCard(vm).status, 'OK');
    assert.equal(dq.reduce((a, b) => a + b, 0), 0);
    assert.ok(div === undefined || div.status === 'OK');
    const withheld = inv.slides.map((s) => (notesOf(s).match(/A part of a finding on this slide is withheld/g) ?? []).length);
    assert.ok(withheld.reduce((a, b) => a + b, 0) <= 1, withheld.join(','));
    // the long finding starts on a fresh page: no other card shares the page of its first piece
    assert.deepEqual(result.printed[perfPages[0]!], [key]);
    assert.equal(inv.slides.filter((s) => s.shapes.some((o) => / bullets$/.test(o.name))).map(pieceOf).join(' ').includes(perfCard(vm).text!), true);
  });

  test('W-119b (was the EXPECTED GAP): an analyst\'s edited text longer than a slide continues at its sentences; nothing lost, no refusal', async () => {
    const { c, rules } = book(funds(28));
    const k = perfCard(observationsVM(c, {}, rules));
    // W-115a1 re-pin (D103 E6: the OK data-quality line no longer takes room): 90 sentences now fit one slide, 92 do not (was 90)
    const text = Array.from({ length: 92 }, (_x, i) => `The analyst writes sentence number ${i + 1} about the funds of this family and what to watch next.`).join(' ');
    const edit: ObservationEdit = { key: k.key, scopeKey: 'family', ruleId: k.ruleId, fingerprint: k.fingerprint, textGenerated: k.text!, text, editedAt: '2026-12-10T10:00:00Z' };
    const vm = observationsVM(c, { [k.key]: edit }, rules);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.ok(result.pages >= 2, `${result.pages}`);
    assert.deepEqual(result.leftOut, []);
    const texts = inv.slides.map(pieceOf);
    assert.equal(texts.join(' '), text);
    for (const t of texts) assert.ok(t.endsWith('next.'), t.slice(-60));
    inv.slides.forEach((s, i) => {
      assertContentArea(s); assertLint(s);
      assert.equal(labelOf(s), null, 'an edit has no continuation label');
      assert.equal(headingsOf(s)[0], i === 0 ? 'What drives portfolio return?' : 'What drives portfolio return? (continued)');
    });
  });

  test('performance: 60 and 300 funds (reported, no wall-clock assertion)', async () => {
    for (const n of [60, 300]) {
      const vm = observationsVM(book(funds(n)).c, {}, [PERF_06]);
      const t0 = performance.now();
      const { result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
      // 300 long-named funds: the diagnosis alone is longer than a slide (D33)
      assert.ok(result.pages >= 1);
      console.log(`# W-119a: ${n} funds: ${result.pages} page(s), left out ${result.leftOut.length}, ${(performance.now() - t0).toFixed(0)} ms`);
    }
  });
});
