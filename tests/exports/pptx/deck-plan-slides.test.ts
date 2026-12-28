// covers: CR-0043
// CR-0043, on whole decks: what the slides beside the adviser's plan say of it (the tint of a fund sold whole on
// the performance sheet, the AI Analyst's draft named as another plan), and one unit of money in a deck.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { C22_EXIT_NOTE } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { C40_OWN, c40Text } from '../../../app/src/exports/pptx/components/C-40-ai-analyst.ts';
import { smallBook, type DeckBook } from '../../fixtures/deck-books.ts';
import { addRowInput } from '../../../app/src/views/worksheet-vm.ts';
import { entry } from '../../helpers/rebalancing-plan.ts';
import { checkSlide } from '../../helpers/deck-checks.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';

const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const rb = once(() => rebalancingDeck({ channel: 'release', toggles: true }));
const small = once(() => deckOfBook(smallBook(), { channel: 'release', toggles: true }));
const slidesOf = (d: BookDeck, id: string): Slide[] => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
const textOf = (s: Slide): string => [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))].join('\n');

test('C-15 Proposed: the current slide\'s line, said of the portfolio after the plan, from its own table', async () => {
  const [now, after] = (['C-15:current', 'C-15:post'] as const).map((id) => rb().then((d) => slidesOf(d, id)[0]!.shapes.find((x) => x.name === 'C-15 insight')!.text));
  assert.match(await now!, /Bank is the largest sector, ahead of Healthcare, the next\.$/);
  assert.match(await after!, /After the plan, Bank is the largest sector, ahead of Healthcare, the next\.$/);
});

const tintedOf = (d: BookDeck): string[] => slidesOf(d, 'C-22').flatMap((s) => s.tables.flatMap((t) => t.rows.filter((r) => r.cells.every((c) => c.fill === 'FBE5D6')).map((r) => r.cells[0]!.text)));
const ONE = 'Sample Member One', TWO = 'Sample Member Two';
const SHARED = 'Axis Large Cap Fund-Reg(G)', PMS = 'Carnelian Shift Strategy';
/** Two members hold the same large-cap fund; one of them holds a PMS, which the performance sheet prints under its return file's name. */
function sharedBook(members: readonly string[]): DeckBook {
  const row = (client: string, n: number, name: string, lakh: number, cat: string, over = {}) => ({
    client, name, cat, asset: 'Equity', folio: `DX-${n}`, amc: 'Axis', product: 'Mutual Funds', dist: 'Centricity',
    units: 900 + n, invested: lakh * 80_000, mv: lakh * 100_000, xirr: 11.2, bmxirr: 11.9, days: 760, purchase: [2024, 5, 13] as [number, number, number], ...over });
  const all = [row(ONE, 1, SHARED, 126, 'Large Cap Fund'), row(ONE, 2, 'Axis Flexi Cap Fund-Reg(G)', 40, 'Flexi Cap Fund'),
    row(ONE, 3, PMS, 55, 'PMS', { product: 'PMS', amc: '', units: null }), row(TWO, 4, SHARED, 33, 'Large Cap Fund'), row(TWO, 5, 'Axis Focused Fund-Reg(G)', 28, 'Focused Fund')];
  const book = all.filter((r) => members.includes(r.client));
  return { id: 'family', title: 'a fund two members hold', holdings: book.length, members: members.length, distributors: 1, book };
}
const exits = (list: ReadonlyArray<readonly [name: string, client: string]>) => (store: BookDeck['store']): void => {
  for (const [name, client] of list) {
    const e = entry(store, name);
    store.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients.find((c) => c.label === client)!.client as string, 'Exit', null)! });
  }
  store.dispatch({ type: 'plan-cash', on: true });
};
const sharedDeck = async (members: readonly string[], list: Parameters<typeof exits>[0]): Promise<BookDeck> => {
  const d = await deckOfBook(sharedBook(members), { channel: 'release', rebalance: exits(list) });
  assert.equal(slidesOf(d, 'C-27').length, 1, 'the deck has the plan');
  return d;
};
const saysExit = (d: BookDeck): boolean => slidesOf(d, 'C-22').some((s) => textOf(s).includes(C22_EXIT_NOTE));

test('C-22: a fund two members hold, sold whole by one of them only, is not tinted on the family\'s sheet; in a review of that member alone it is', async () => {
  const family = await sharedDeck([ONE, TWO], [[SHARED, TWO]]);
  assert.ok(textOf(slidesOf(family, 'C-22')[0]!).includes(SHARED));
  assert.deepEqual(tintedOf(family), []);
  assert.equal(saysExit(family), false);
  const alone = await sharedDeck([TWO], [[SHARED, TWO]]);
  assert.deepEqual(tintedOf(alone), [SHARED]);
  assert.equal(saysExit(alone), true);
});

test('C-22: the same fund sold whole by both members is tinted on the family\'s sheet', async () => {
  const d = await sharedDeck([ONE, TWO], [[SHARED, ONE], [SHARED, TWO]]);
  assert.deepEqual(tintedOf(d), [SHARED]);
  assert.equal(saysExit(d), true);
});

test('C-22: a PMS sold whole is tinted under the name its return file gives it', async () => {
  const d = await sharedDeck([ONE, TWO], [[PMS, ONE]]);
  assert.deepEqual(tintedOf(d), ['Carnelian Capital - Shift Strategy']);
  assert.equal(saysExit(d), true);
});

test('C-22 and the plan are the family\'s: a deck of one client has neither, so its footnote never speaks of a sale', async () => {
  const d = await sharedDeck([ONE, TWO], [[SHARED, TWO]]), store = d.store;
  for (const id of ['C-22', 'C-27']) assert.equal(d.plan.manifest.slides.find((x) => x.id === id)?.dataPresent, true, `family ${id}`);
  for (const kind of ['client', 'advisor']) {
    store.dispatch({ type: 'scope-picked', key: store.get().lookthrough.result!.scopes.map((x) => x.basis.key).find((k) => k.startsWith(`${kind}:`))! });
    const plan = deckPlanOf(deckInputsOf(store.get(), 'compute')!);
    assert.equal(plan.scope.kind, kind);
    for (const id of ['C-22', 'C-27']) assert.equal(plan.manifest.slides.find((x) => x.id === id)?.dataPresent ?? false, false, `${kind} ${id}`);
  }
});

test('C-22: the funds the plan sells whole are tinted, and only those', async () => {
  const d = await rb(), a = deckInputsOf(d.store.get(), 'compute')!.scenario!.after!;
  const sold = a.worksheet.rows.filter((r) => r.action === 'Exit').map((r) => r.name);
  const tinted = tintedOf(d);
  assert.ok(tinted.length > 0);
  assert.deepEqual(tinted.filter((x) => !sold.includes(x)), []);
  assert.ok(textOf(slidesOf(d, 'C-22')[0]!).includes(C22_EXIT_NOTE));
  assert.ok(slidesOf(await small(), 'C-22').every((s) => !textOf(s).includes(C22_EXIT_NOTE)));
});

test('C-40 beside the adviser\'s plan: off by default; ticked, it says that it is another plan; a line to a line, no dash, no points, no note', async () => {
  const d = await rb();
  assert.equal(d.plan.manifest.slides.find((x) => x.id === 'C-40')!.byDefault, false);
  const slides = slidesOf(d, 'C-40');
  assert.equal(slides.length, 3);
  assert.match(textOf(slides[0]!), /separate from the adviser's plan/);
  for (const s of slides.slice(1)) assert.ok(s.shapes.find((x) => x.name === 'chrome footnote')!.text.startsWith(C40_OWN));
  for (const s of slides) assert.deepEqual(checkSlide(s, 'C-40', 99).map((f) => `${f.check}: ${f.detail}`), []);
  // CR-0049: the summary's two tables end at the same height, whatever their rows
  const ends = slides[0]!.shapes.filter((x) => /^C-40 (?:actions|effect) table$/.test(x.name)).map((x) => x.y + x.h);
  assert.equal(ends.length, 2);
  assert.ok(Math.abs(ends[0]! - ends[1]!) < 1, `the tables end at ${ends.join(' and ')} pt`);
  const names = slides[2]!.tables[0]!.rows.slice(1).map((r) => r.cells[0]!.text);
  for (const n of names) assert.match(n, /\n(?:Exit|Partial Rebalance)\b/, 'the action stands under its holding');
  assert.deepEqual([c40Text('a gap of +3.00pp; above the cap by 1.45pp, +0.40pp and 0.996 pp'), c40Text('5Y 6.24% against 6.37%')], ['a gap of +3.00%; above the cap by 1.45%, +40 bps and 1.00%', '5Y 6.24% against 6.37%']);
});

test('one unit of money in a deck: a book in lakh names no crore on the cost and fund slides, and its amounts are the holdings sheet\'s', async () => {
  const d = await small();
  const held = textOf(slidesOf(d, 'C-21')[0]!);
  for (const id of ['C-25', 'C-46', 'C-47']) for (const s of slidesOf(d, id)) {
    const t = textOf(s);
    assert.doesNotMatch(t, /Crore|\bCr\b/, id);
    for (const amount of ['24.00', '18.00']) assert.ok(t.includes(amount) && held.includes(amount), `${id} ${amount}`);
  }
});
