// covers: CR-0043
// CR-0043, on whole decks: what the slides beside the adviser's plan say of it (the facts after the plan on the Review Snapshot, the tint
// of a fund sold whole on the performance sheet, the AI Analyst's draft named as another plan), and one unit of money in a deck.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterPlanScreenVM } from '../../../app/src/views/rebalancing-after-screen.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { AFTER_PLAN, type SnapshotFact } from '../../../app/src/commentary/snapshot.ts';
import { renderSnapshot } from '../../../app/src/exports/pptx/components/C-07-snapshot.ts';
import { C22_EXIT_NOTE } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { exitedNames } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { C40_OWN, c40Text } from '../../../app/src/exports/pptx/components/C-40-ai-analyst.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { smallBook } from '../../fixtures/deck-books.ts';
import { checkSlide } from '../../helpers/deck-checks.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { deckOf } from './sheet-deck.ts';

const once = <T>(f: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
const rb = once(() => rebalancingDeck({ channel: 'release', toggles: true }));
const small = once(() => deckOfBook(smallBook(), { channel: 'release', toggles: true }));
const slidesOf = (d: BookDeck, id: string): Slide[] => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
const textOf = (s: Slide): string => [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))].join('\n');
const snapshot = (d: BookDeck): string[] => slidesOf(d, 'C-07').flatMap((s) => s.shapes.find((x) => x.name === 'C-07 text')!.text.split('\n'));

test('C-07: the facts the plan changes, on the same slide, each figure the plan\'s own as section 6 has it; none without a plan', async () => {
  const d = await rb();
  assert.equal(slidesOf(d, 'C-07').length, 1);
  const lines = snapshot(d), at = lines.indexOf(AFTER_PLAN);
  assert.ok(at > 0);
  const now = lines.slice(0, at), after = lines.slice(at + 1);
  assert.deepEqual(after.map((l) => l.replace(/\. .*$/, () => '')), ['Asset allocation', 'Market caps', 'Largest sectors', 'Largest stocks', 'Fund houses', 'Debt funds'], 'neither the value nor a past return is said of a plan');
  assert.ok(after.every((l) => !now.includes(l)), 'a fact the plan leaves as it is, is not said again');
  const s = d.store.get(), a = deckInputsOf(s, 'compute')!.scenario!.after!;
  const screen = afterPlanScreenVM(a, s.review!, { thresholdPct: s.overlap.thresholdPct });
  assert.ok(screen.kind === 'after');
  const own = JSON.stringify([screen.allocation, screen.houses, screen.post]);
  const figures = after.flatMap((l) => l.match(/\d+\.\d\d/g) ?? []);
  assert.ok(figures.length > 15);
  for (const f of figures) assert.ok(own.includes(f), `${f} is not a figure of the plan`);
  assert.ok(!(snapshot(await small())).includes(AFTER_PLAN));
});

test('C-07: facts that do not fit one slide with those after the plan go to a slide of their own; no fact is lost', async () => {
  const fact = (i: number): SnapshotFact => ({ id: `f${i}`, label: `Fact ${i}.`, text: 'a sentence of some length on the portfolio, as the slide has it. '.repeat(4).trim(), figures: [] });
  const facts = Array.from({ length: 10 }, (_x, i) => fact(i)), after = Array.from({ length: 7 }, (_x, i) => fact(100 + i));
  const { inv, result } = await deckOf((pptx) => renderSnapshot(pptx, facts, { logo: null, measure: cambria, previewMarker: null, footnote: [], after }));
  assert.equal(result.pages, 2);
  const texts = inv.slides.map((s) => s.shapes.find((x) => x.name === 'C-07 text')!.text.split('\n'));
  assert.deepEqual([texts[0]!.length, texts[1]!.length, texts[1]![0]], [10, 8, AFTER_PLAN]);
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
