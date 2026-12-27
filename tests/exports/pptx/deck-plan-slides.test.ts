// covers: CR-0043
// CR-0043, on whole decks: what the slides beside the adviser's plan say of it (the tint of a fund sold whole on
// the performance sheet, the AI Analyst's draft named as another plan), and one unit of money in a deck.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { C22_EXIT_NOTE } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { exitedNames } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { C40_OWN, c40Text } from '../../../app/src/exports/pptx/components/C-40-ai-analyst.ts';
import { smallBook } from '../../fixtures/deck-books.ts';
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

test('C-22: the funds the plan sells whole are tinted, and only those', async () => {
  const d = await rb(), a = deckInputsOf(d.store.get(), 'compute')!.scenario!.after!;
  const sold = [...exitedNames(a.worksheet)];
  const tinted = slidesOf(d, 'C-22').flatMap((s) => s.tables.flatMap((t) => t.rows.filter((r) => r.cells.every((c) => c.fill === 'FBE5D6')).map((r) => r.cells[0]!.text)));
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
