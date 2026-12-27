// covers: E-71 DA-24 KI-368 D214 M9 (ticket item 2)
// W-187 item 2 (D214): the Direct Equity performance slide. The live deck prints the Direct Equity bucket; the new deck now
// draws it on C-22 with the figures section 5 shows for that bucket (the 1Y, 3Y and 5Y CAGR of D-023 point 4 is not in the
// store, so the screen's STOCK_RET figures are the figures). The picker's "left out" note is gone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckPerformanceVM, deckPlanOf, NOTE_C22_PLAN } from '../../../app/src/views/deck-picker-vm.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { figureText } from '../../../app/src/exports/pptx/client-table.ts';

const lib = loadPptxGenJS();

test('W-187: family-a: C-22 draws the Direct Equity table, row for row and figure for figure the screen\'s bucket', async () => {
  const w = nodeWiring() as NodeWiring;
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  acknowledgeAllCatalogue(store);
  const s = store.get();
  // The screen's bucket (section 5 opens on the Regular plans) and the deck's are the same table.
  const screen = buildPerformanceVM(s.performance, 'regular').buckets.find((b) => b.key === 'Direct Equity');
  assert.ok(screen, 'family-a has a Direct Equity bucket on screen');
  const deck = deckPerformanceVM(s.performance).vm.buckets.find((b) => b.key === 'Direct Equity')!;
  assert.deepEqual(deck.rows.map((r) => r.name), screen.rows.map((r) => r.name));
  assert.deepEqual(deck.cols, screen.cols);
  const plan = deckPlanOf(deckInputsOf(s)!);
  assert.equal(plan.notes['C-22'], NOTE_C22_PLAN, 'no "left out" note');
  const out = await store.exportFrameDeck({ kind: 'section', sectionId: 'annexure' }); // CR-0035: the performance sheets' section
  assert.ok(out.kind === 'deck');
  const slides = (await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides;
  const de = slides.filter((sl) => sl.shapes.find((o) => o.name === 'chrome title')!.text.includes('DIRECT EQUITY'));
  assert.ok(de.length >= 1, 'a slide with the Direct Equity table');
  // beside other tables the table's first head is its name; alone, the slide holds no other
  const printed = de.flatMap((sl) => (sl.tables.length === 1 ? sl.tables : sl.tables.filter((t) => t.rows[0]!.cells[0]!.text === 'Direct Equity'))).flatMap((t) => t.rows.slice(1).map((r) => r.cells.map((c) => c.text)));
  for (const r of deck.rows) {
    if (r.kind !== 'fund') continue;
    const line = printed.find((p) => p[0]!.startsWith(r.name));
    assert.ok(line, `${r.name} printed`);
    // Every return figure of the row, in the bucket's tenor order, as the screen prints it.
    const tenors = deck.cols.map((c) => figureText(r.cells[c]!).replace(/%$/, ''));
    for (const t of tenors) assert.ok(line.includes(t), `${r.name}: ${t} in ${line.join(' | ')}`);
  }
});
