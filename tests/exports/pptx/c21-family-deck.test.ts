// covers: E-57 DA-23 D214 M9 (ticket item 1)
// W-187 item 1 (D214): C-21 in the FAMILY deck. Every client's holdings sheet, one after the other in section 5's order
// (largest market value first, the live deck's order), each paged on its own with its client's label in the title (CR-0039),
// the figures those of section 5's view-model. The picker lists Holdings once for the family with the number of clients.
// A family of 30 clients and 600 holdings still builds (time and slides measured and printed).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckPlanOf, noteC21Family } from '../../../app/src/views/deck-picker-vm.ts';
import { buildHoldingsVM } from '../../../app/src/views/holdings.ts';
import { figureText } from '../../../app/src/exports/pptx/client-table.ts';
import { C21_NAMES } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';

const lib = loadPptxGenJS();
const CR = 10_000_000;

const wiringOf = new WeakMap<Store, NodeWiring>();
function storeWith(rows: readonly BookRow[], id: string): Store {
  const w = nodeWiring() as NodeWiring;
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  wiringOf.set(store, w);
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: baseWith(rows) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return store;
}

const holdingsSlides = async (bytes: Uint8Array): Promise<Slide[]> =>
  (await slideInventory(bytes, lib.JSZip)).slides.filter((s) => s.tables.some((t) => t.name === C21_NAMES.table));
/** The client a slide names, in the title's capitals. */
const labelOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome title')!.text.replace('PORTFOLIO HOLDINGS: ', '').replace(/ \(\d+\/\d+\)$/, '');

async function familyHoldings(store: Store): Promise<{ slides: Slide[]; ids: string[] }> {
  const out = await store.exportFrameDeck({ kind: 'section', sectionId: 'holdings-performance' });
  assert.ok(out.kind === 'deck', JSON.stringify(out).slice(0, 300));
  return { slides: await holdingsSlides(wiringOf.get(store)!.last.pptx!.bytes), ids: out.slideIds };
}

test('W-187: three clients, the family deck: each client\'s sheet in section 5\'s order, its label, its Grand Total as on screen', async () => {
  // Hand-made: three clients whose market values order them Gamma (5 Cr), Alpha (3 Cr), Beta (1 Cr); the file order is
  // Alpha, Beta, Gamma, so the deck's order is the screen's, not the file's.
  const rows: BookRow[] = [
    bookRow({ client: 'Alpha Client', name: 'Alpha Equity Fund', asset: 'Equity', mv: 2 * CR }),
    bookRow({ client: 'Alpha Client', name: 'Alpha Debt Fund', asset: 'Debt', mv: 1 * CR }),
    bookRow({ client: 'Beta Client', name: 'Beta Equity Fund', asset: 'Equity', mv: 1 * CR }),
    bookRow({ client: 'Gamma Client', name: 'Gamma Equity Fund', asset: 'Equity', mv: 4 * CR }),
    bookRow({ client: 'Gamma Client', name: 'Gamma Hybrid Fund', asset: 'Hybrid', mv: 1 * CR }),
  ];
  const store = storeWith(rows, 'w187-three');
  const s = store.get();
  const plan = deckPlanOf(deckInputsOf(s)!);
  const entry = plan.picker.groups.flatMap((g) => g.entries).find((e) => e.id === 'C-21')!;
  assert.equal(entry.state, 'selectable');
  assert.equal(plan.notes['C-21'], noteC21Family(3));
  assert.equal(plan.manifest.slides.filter((x) => x.id === 'C-21').length, 1, 'listed once');
  const { slides, ids } = await familyHoldings(store);
  // The section's order is unchanged: Holdings before Performance.
  assert.ok(ids.indexOf('C-21') >= 0 && (ids.indexOf('C-22') < 0 || ids.indexOf('C-21') < ids.indexOf('C-22')));
  const vm = buildHoldingsVM(s.review!, { returns: null, deck: true });
  assert.deepEqual(vm.clients.map((c) => c.title), ['Gamma Client', 'Alpha Client', 'Beta Client']);
  assert.deepEqual(slides.map(labelOf), vm.clients.map((c) => c.title.toUpperCase()));
  // Each slide's last table row is its client's Grand Total, cell for cell the view-model's text.
  slides.forEach((sl, i) => {
    const t = sl.tables[0]!;
    const last = t.rows[t.rows.length - 1]!.cells.map((c) => c.text);
    const grand = vm.clients[i]!.rows.find((r) => r.level === 'grand')!;
    const numeric = vm.columns.filter((c) => c.id !== 'name' && c.id !== 'purchaseDate' && c.id !== 'distributor');
    const at = (id: string): number => vm.columns.findIndex((c) => c.id === id);
    for (const c of numeric) assert.equal(last[at(c.id)], `${figureText(grand.cells[c.id as 'cmv'])}${grand.cells[c.id as 'cmv'].marker === 'average' ? '*' : ''}`, `${vm.clients[i]!.title} ${c.id}`);
  });
  // No client id on a slide: the ids are per-review keys; the labels are the file's (or the analyst's).
  for (const c of vm.clients) for (const sl of slides) assert.ok(!sl.xml.includes(`>${c.key}<`), 'no client id printed');
});

test('W-187: an analyst\'s client label replaces the file\'s on the family deck\'s titles', async () => {
  const rows: BookRow[] = [
    bookRow({ client: 'Alpha Client', name: 'Alpha Equity Fund', asset: 'Equity', mv: 2 * CR }),
    bookRow({ client: 'Beta Client', name: 'Beta Equity Fund', asset: 'Equity', mv: 1 * CR }),
  ];
  const store = storeWith(rows, 'w187-label');
  const id = store.get().review!.clients.find((c) => c.label === 'Beta Client')!.id;
  store.dispatch({ type: 'client-label', clientId: id, label: 'Second Client' });
  acknowledgeAllCatalogue(store);
  const { slides } = await familyHoldings(store);
  assert.deepEqual(slides.map(labelOf), ['ALPHA CLIENT', 'SECOND CLIENT']);
});

test('W-187: 30 clients and 600 holdings: the family deck builds; every client once, in order, each paged on its own', async () => {
  const rows: BookRow[] = [];
  for (let c = 0; c < 30; c++) {
    for (let h = 0; h < 20; h++) {
      const asset = h % 4 === 0 ? 'Debt' : h % 7 === 0 ? 'Hybrid' : 'Equity';
      rows.push(bookRow({ client: `Client ${String(c + 1).padStart(2, '0')}`, name: `Synthetic Scheme ${c + 1}-${h + 1} Regular Growth`, asset, product: h % 5 === 0 ? 'PMS' : 'Mutual Funds', mv: Math.round((1 + c * 0.03 + h * 0.001) * CR / 10) }));
    }
  }
  const t0 = performance.now();
  const store = storeWith(rows, 'w187-thirty');
  const t1 = performance.now();
  const { slides } = await familyHoldings(store);
  const t2 = performance.now();
  const vm = buildHoldingsVM(store.get().review!, { returns: null, deck: true });
  assert.equal(vm.clients.length, 30);
  // Every client in section 5's order (each client's pages together).
  const order: string[] = [];
  for (const sl of slides) { const l = labelOf(sl); if (order[order.length - 1] !== l) order.push(l); }
  assert.deepEqual(order, vm.clients.map((c) => c.title.toUpperCase()));
  const items = slides.reduce((a, sl) => a + sl.tables[0]!.rows.filter((r) => /^Synthetic Scheme/.test(r.cells[0]!.text)).length, 0);
  assert.equal(items, 600, 'every holding printed once');
  console.log(`W-187 measure: 30 clients, 600 holdings: review ${Math.round(t1 - t0)} ms, holdings section deck ${Math.round(t2 - t1)} ms, ${slides.length} holdings slides`);
  assert.ok(t2 - t1 < 60_000, 'the section deck builds within a minute');
});
