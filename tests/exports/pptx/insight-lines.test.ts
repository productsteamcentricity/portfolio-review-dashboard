// covers: D214 D-029 M9 (ticket item 3: insight lines)
// W-187 item 3: the insight lines on C-08, C-11, C-15 and C-17 of the family deck, and the same sentences on the screen
// blocks (sections 2 and 4) under their tables. The box never covers a table and keeps its own type sizes; a slide with no
// room leaves it out and says so in the renderer's result.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStore, type Store } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { REPO } from '../../helpers/sheetjs.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { newInsights } from '../../parity/insights-compare.ts';
import { renderC08 } from '../../../app/src/exports/pptx/components/C-08-allocation-slide.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckAmcInsight, deckAssetInsight, deckEquityInsight } from '../../../app/src/commentary/insight-lines.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckLookthroughOf } from '../../../app/src/views/deck-picker-vm.ts';
import { equityVM } from '../../../app/src/views/lookthrough.ts';
import { screenLookthroughOptions } from '../../../app/src/exports/pptx/screen-deck.ts';
import { buildAmcVM } from '../../../app/src/views/amc.ts';
import { profileNameOf } from '../../../app/src/views/profile-choice.ts';
import { plainInsight } from '../../../app/src/exports/pptx/deck-notes.ts';
import { typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';

const lib = loadPptxGenJS();

function familyA(mode: 'RO' | 'RB' = 'RO'): { store: Store; w: NodeWiring } {
  const w = nodeWiring() as NodeWiring;
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  if (mode === 'RB') store.dispatch({ type: 'review-mode', mode: 'RB' });
  acknowledgeAllCatalogue(store);
  return { store, w };
}

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

test('W-187: family-a deck: one insight on C-08, C-11 and C-15, the deck\'s sentence without a figure, over no table, at its own sizes', async () => {
  const { store, w } = familyA();
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  const slides: Slide[] = (await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides;
  const inp = deckInputsOf(store.get())!, x = deckLookthroughOf(inp, 'family')!, eq = equityVM(x, screenLookthroughOptions(inp));
  // CR-0041: the Review Snapshot states the shares; the line says what they mean
  const want = {
    asset: deckAssetInsight(inp.overview, eq, profileNameOf(store.get().ipsProfile)),
    amc: deckAmcInsight(x.amc, buildAmcVM({ amc: x.amc, holdings: inp.review.holdings, unit: inp.review.displayUnit }), 'RO'),
    equity: deckEquityInsight(eq, x.equity.sectorTop3.keys[0] ?? null),
  };
  for (const s of Object.values(want)) assert.doesNotMatch(s!, /\d%|\d\.\d|\u20b9/);
  // CR-0038: one rounded box, without the markers of the screen; C-17's sentence is its footnote, on the funds the slide shows.
  const byComp: Record<string, keyof typeof want> = { 'C-08': 'asset', 'C-11': 'amc', 'C-15': 'equity' };
  for (const [comp, kind] of Object.entries(byComp)) {
    const boxes = slides.flatMap((s) => s.shapes.filter((o) => o.name === `${comp} insight`).map((o) => ({ s, o })));
    assert.equal(boxes.length, 1, `${comp}: one insight`);
    const { s, o } = boxes[0]!;
    assert.equal(o.text.replace(/\s+/g, ' ').trim(), `INSIGHT ${plainInsight(want[kind]!)}`);
    assert.ok(o.runs.every((r, i) => r.size !== null && r.size >= typeSize(i === 0 ? 'insightLabel' : 'insightText')), `${comp}: ${o.runs.map((r) => r.size).join()}`);
    for (const t of s.shapes.filter((x) => x.kind === 'table' || x.kind === 'chart' || x.name === 'chrome footnote')) assert.ok(!overlaps(o, t), `${comp}: the insight covers ${t.name}`);
  }
  assert.ok(!slides.some((s) => s.shapes.some((o) => /^C-17 insight/.test(o.name))));
  // No insight on the slides live prints none for: debt analytics, holdings, performance.
  assert.ok(!slides.some((s) => s.shapes.some((o) => /^C-(16|21|22) insight/.test(o.name))));
});

test('W-187: C-08: under the table where it ends; a sentence the room cannot hold at its own size is left out, and the result says so', async () => {
  const { store } = familyA();
  const vm = store.get().vm!;
  const c08 = (insight?: string) => renderC08(new lib.PptxGenJS() as PptxPresentation, vm, { logo: null, measure: cambria, previewMarker: null, ...(insight === undefined ? {} : { insight }) });
  assert.deepEqual(c08('A sentence that needs a line.').insight, { page: 1 });
  const long = Array.from({ length: 120 }, (_x, i) => `Clause ${i + 1} of a sentence too long for the room.`).join(' ');
  assert.equal(c08(long).insight, 'left-out');
  assert.equal(c08().insight, null);
  // A table running over two pages: the insight on the page where it ends.
  const rows = vm.allocation.rows;
  const product = rows.find((r) => r.kind === 'product')!;
  const many = { ...vm, allocation: { ...vm.allocation, rows: [rows[0]!, ...Array.from({ length: 27 }, (_x, i) => ({ ...product, label: `Product ${i + 1}` })), rows[rows.length - 1]!] } };
  const r = renderC08(new lib.PptxGenJS() as PptxPresentation, many, { logo: null, measure: cambria, previewMarker: null, insight: 'A sentence that needs a line.' });
  assert.equal(r.pages, 2);
  assert.deepEqual(r.insight, { page: 2 });
});

test('W-187: the screen shows the same sentences under the fund houses (rendered) and through the one InsightLine', async () => {
  const { store } = familyA();
  const state = store.get();
  const want = newInsights(store, 'RO');
  const amc = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'amc-table.tsx')))['AmcSection'] as (p: unknown) => unknown;
  assert.equal(render(amc({ store, state })).byId.get('amc-insight'), `INSIGHT ${want.amc}`);
  const line = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'insight-line.tsx')))['InsightLine'] as (p: unknown) => unknown;
  for (const k of ['asset', 'equity', 'overlap'] as const) assert.equal(render(line({ id: 'x', text: want[k] })).byId.get('x'), `INSIGHT ${want[k]}`);
  assert.equal(render(line({ id: 'x', text: null })).text, '');
});
