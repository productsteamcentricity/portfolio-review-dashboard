// covers: E-45 U-59 E-121
// The SWOT end to end on the synthetic book syn-standard: the store's state gives the view-model (views/swot-vm.ts), section
// 3 prints its four boxes in the mode picked, the deck's C-14 prints the same sentences (one slide two by two, or the stacked
// slides when they do not fit, never cut, never under the body size), and the Observations sheet carries the same sentences
// in its SWOT block. Review Only hides the proposals and says how many; With Rebalancing shows them.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../helpers/sheetjs.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { createStore, deckInputsOf } from '../../app/src/ui/store.ts';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { swotVM, SWOT_FAMILY_ONLY, type SwotVM } from '../../app/src/views/swot-vm.ts';
import { boxLines, SWOT_EMPTY, SWOT_QUADRANTS, SWOT_TITLE, swotShown } from '../../app/src/observations/swot.ts';
import { c14SwotIncluded, renderC14Swot } from '../../app/src/exports/pptx/components/C-14-swot.ts';
import { typeSize } from '../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { deckOf, assertContentArea, assertLint, MARKER } from '../exports/pptx/sheet-deck.ts';
import { observationsSheet, ROW_SWOT, workbookObservationsOf } from '../../app/src/exports/xlsx/sheets/observations.ts';
import { deckGlanceOf, deckObservationsOf, deckSwotOf } from '../../app/src/views/deck-picker-vm.ts';
import { glanceVM } from '../../app/src/views/swot-vm.ts';
import { GLANCE_HEADINGS, GLANCE_TITLE } from '../../app/src/observations/glance.ts';
import { renderGlance } from '../../app/src/exports/pptx/components/C-13-glance.ts';
import { compositionFor } from '../../app/src/views/observations-vm.ts';
import { glanceRows, ROW_GLANCE } from '../../app/src/exports/xlsx/sheets/observations.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx');

function accepted(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const vmOf = (s: AppState, mode: 'RO' | 'RB' = s.observations.mode): SwotVM =>
  swotVM({ review: s.review!, lookthrough: s.lookthrough, scopeKey: s.scopeKey, performance: s.performance, irrReturns: s.irr.returns, mode })!;

describe('W-185 the SWOT on screen, on the slide and on the sheet', () => {
  test('the view-model: the family, both modes from one run, the footnote with the as-on date', () => {
    const s = accepted().get();
    const ro = vmOf(s, 'RO'), rb = vmOf(s, 'RB');
    assert.equal(ro.scopeKey, 'family');
    assert.equal(ro.familyOnly, null);
    assert.match(ro.footnote, /, as on 30 Sep 2026\.$/);
    assert.ok(SWOT_QUADRANTS.some((q) => rb.shown[q].sentences.length > 0), 'the synthetic book fires sentences');
    for (const q of SWOT_QUADRANTS) {
      // every Review Only sentence is a fact the With Rebalancing box also states, or the fact part of one of its sentences
      for (const t of ro.shown[q].sentences) assert.ok(rb.result[q].some((x) => x.ro === t), t);
      assert.equal(ro.shown[q].keptForRb, rb.result[q].filter((x) => x.ro !== x.rb).length);
    }
    // a scope the look-through does not have: the family's boxes, with the sentence
    const other = swotVM({ review: s.review!, lookthrough: s.lookthrough, scopeKey: 'client:none', performance: s.performance, irrReturns: null, mode: 'RO' })!;
    assert.equal(other.familyOnly, SWOT_FAMILY_ONLY);
    assert.deepEqual(other.shown, ro.shown);
  });

  test('section 3 prints the four boxes, each box\'s sentences, empty line and kept line, and the footnote', async () => {
    const S3 = (await loadTsx(FILE))['S3Observations'] as (p: { store: Store; state: AppState }) => unknown;
    const s = accepted().get();
    const r = render(h(S3 as never, { store: undefined as never, state: s }));
    const vm = vmOf(s);
    for (const q of SWOT_QUADRANTS) {
      const box = r.byId.get(`swot-${q}`)!;
      assert.ok(box.startsWith(SWOT_TITLE[q]), q);
      const b = boxLines(vm.shown[q]);
      for (const t of b.sentences) assert.ok(box.includes(t), t);
      if (b.empty) assert.ok(box.includes(SWOT_EMPTY));
      if (b.kept) assert.ok(box.includes(b.kept));
    }
    assert.equal(r.byId.get('swot-foot'), vm.footnote);
    // the SWOT's own boxes and footnote carry no en or em dash (the section's other blocks, the CIO pages among them, have their
    // own test: a dash there only stands alone in a cell for a value not read, D-029; tests/integration/w240-release-follow-ups.test.ts)
    for (const k of [...SWOT_QUADRANTS.map((q) => `swot-${q}`), 'swot-foot']) assert.doesNotMatch(r.byId.get(k)!, /[–—]/, k);
  });

  test('C-14: the same sentences, one slide when they fit; stacked slides otherwise; nothing cut', async () => {
    const s = accepted().get();
    const vm = vmOf(s, 'RB');
    assert.ok(c14SwotIncluded(vm));
    const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
    const one = await deckOf((p) => renderC14Swot(p, vm, opts));
    for (const q of SWOT_QUADRANTS) assert.deepEqual(one.result.printed[q], vm.shown[q].sentences);
    one.inv.slides.forEach((sl) => { assertContentArea(sl); assertLint(sl); });
    const onSlides = one.inv.slides.flatMap((sl) => sl.shapes.map((o) => o.text)).join(' ');
    for (const q of SWOT_QUADRANTS) for (const t of vm.shown[q].sentences) assert.ok(onSlides.includes(t), t);
    // a book with many long sentences: stacked, Strengths and Weaknesses first, every sentence once, body size throughout
    const long = 'A long sentence of fact about the portfolio that runs across most of the box and then some more words to wrap it. '.repeat(3).trim();
    const big: SwotVM = { ...vm, shown: swotShown({ strengths: Array.from({ length: 30 }, (_, i) => ({ id: `S${i}`, ro: `${i} ${long}`, rb: `${i} ${long}` })), weaknesses: [{ id: 'W', ro: 'One weakness.', rb: 'One weakness.' }], opportunities: [], threats: [{ id: 'T', ro: 'One threat.', rb: 'One threat.' }] }, 'RB') };
    const many = await deckOf((p) => renderC14Swot(p, big, opts));
    assert.equal(many.result.layout, 'stacked');
    assert.ok(many.result.pages >= 3, `${many.result.pages} slides`);
    const order = many.result.slides.flat().map((x) => x.q);
    assert.deepEqual([...new Set(order)], ['strengths', 'weaknesses', 'opportunities', 'threats']);
    assert.ok(many.result.slides.some((sl) => sl.some((x) => x.q === 'strengths' && x.continued)), 'Strengths continue');
    assert.ok(!many.result.slides.some((sl) => sl.some((x) => x.q === 'opportunities') && sl.some((x) => x.q === 'weaknesses')), 'the second pair starts a new slide');
    const printedS = many.result.slides.flat().filter((x) => x.q === 'strengths').flatMap((x) => x.texts);
    assert.equal(printedS.length, 30);
    for (const sl of many.inv.slides) {
      assertContentArea(sl);
      assert.ok(sl.xml.includes(`sz="${typeSize('body') * 100}"`));
    }
  });

  test('the deck picker and the sheet read the same view-model; the sheet carries every sentence in its SWOT block', () => {
    const store = accepted();
    const s = store.get();
    const inp = deckInputsOf(s)!;
    const vm = deckSwotOf(inp, 'family')!;
    assert.deepEqual(vm.shown, vmOf(s).shown);
    const obs = workbookObservationsOf(inp);
    assert.ok('vm' in obs && obs.swot);
    const sheet = observationsSheet(obs, { asOnText: '30 Sep 2026', label: (x) => x });
    const rows = sheet.rows.filter((r) => (r[0] as { v?: string } | null)?.v === ROW_SWOT);
    const cell = (r: unknown[], i: number) => (r[i] as { v?: string } | null)?.v ?? null;
    for (const q of SWOT_QUADRANTS) {
      const mine = rows.filter((r) => cell(r, 2) === SWOT_TITLE[q]);
      assert.deepEqual(mine.map((r) => cell(r, 9)).filter((x) => x !== null), vm.shown[q].sentences, q);
    }
    assert.equal(cell(rows.at(-1)!, 10), vm.footnote);
  });

  test('Portfolio at a glance: at the top of section 3, at the start of C-13 and at the top of the sheet, the same sentences', async () => {
    const store = accepted();
    const s = store.get();
    const inp = deckInputsOf(s)!;
    const o = deckObservationsOf(inp, 'family');
    assert.ok('composition' in o);
    const shown = new Set(o.composition.shown.map((c) => c.observation.ruleId));
    const g = deckGlanceOf(inp, 'family', shown)!;
    // the screen runs its own composition (the same rules shown): the same sentences
    const screenShown = new Set(compositionFor(s.lookthrough, s.scopeKey, 'RO', '2026-09-30', { performance: s.performance, holdings: s.review!.holdings }).composition.shown.map((c) => c.observation.ruleId));
    assert.deepEqual(glanceVM({ review: s.review!, lookthrough: s.lookthrough, scopeKey: 'family', performance: s.performance, irrReturns: s.irr.returns, mode: s.observations.mode }, screenShown)!.shown, g.shown);
    assert.ok(g.shown.sections.asset.length > 0, 'the allocation sentence');
    const S3 = (await loadTsx(FILE))['S3Observations'] as (p: { store: Store; state: AppState }) => unknown;
    const r = render(h(S3 as never, { store: undefined as never, state: s }));
    const top = r.text.indexOf('Portfolio at a glance');
    assert.ok(top >= 0 && top < r.text.indexOf('SWOT analysis'));
    for (const hd of GLANCE_HEADINGS) for (const t of g.shown.sections[hd]) assert.ok(r.byId.get(`glance-${hd}`)!.includes(t), t);
    // the slide
    const d = await deckOf((p) => renderGlance(p, g, { logo: null, previewMarker: MARKER, measure: cambria, scopeLabel: 'Family', asOnText: '30 Sep 2026' }));
    const txt = d.inv.slides.flatMap((sl) => sl.shapes.map((x) => x.text)).join(' ');
    for (const hd of GLANCE_HEADINGS) for (const t of g.shown.sections[hd]) assert.ok(txt.includes(t), t);
    d.inv.slides.forEach((sl) => { assertContentArea(sl); assertLint(sl); });
    // the sheet: the glance rows right after the scope and date notes, before the observations
    const obs = workbookObservationsOf(inp);
    const sheet = observationsSheet(obs, { asOnText: '30 Sep 2026', label: (x) => x });
    const first = sheet.rows.findIndex((row) => (row[0] as { v?: string } | null)?.v === ROW_GLANCE);
    assert.ok(first > 0 && first <= 2, `${first}`);
    assert.deepEqual(glanceRows(g).map((row) => (row.slide as { v?: string } | null)?.v ?? null).filter((x) => x !== null), GLANCE_HEADINGS.flatMap((hd) => g.shown.sections[hd]));
    for (const hd of GLANCE_HEADINGS) assert.ok(GLANCE_TITLE[hd].startsWith('Based on'));
  });
});
