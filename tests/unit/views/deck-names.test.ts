// covers: CR-0037 E-73
// The name the deck prints (app/src/views/deck-names.ts): the names a base file holds, the analyst's ticks and typed name, and the
// store's rules. No name is ever guessed. Invented names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDeckName, DECK_NAME_TOO_LONG, deckNameLine, deckNameOf, joinNames, MAX_DECK_NAME, namesInFile, NO_DECK_NAMES } from '../../../app/src/views/deck-names.ts';
import { deckOfBook, storeOf } from '../../helpers/deck-books-run.ts';
import { DECK_BOOKS } from '../../fixtures/deck-books.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';

describe('the names', () => {
  test('the file\'s names: clients first, then account names, each once whatever its letter case, no type', () => {
    const base = { clients: [{ label: 'Asha Example' }, { label: 'EXAMPLE HOLDINGS LLP' }], holdings: [{ accountNames: ['asha  example', 'Example Trust'] }, {}] };
    assert.deepEqual(namesInFile(base), ['Asha Example', 'EXAMPLE HOLDINGS LLP', 'Example Trust']);
    assert.deepEqual(namesInFile({ clients: [{ label: 'A \u2013 B\u0007' }], holdings: [{ accountNames: [' '] }] }), ['A - B'], 'as a slide prints it');
  });

  test('nothing chosen: null; ticked names joined; a typed name in their place; too long: none, and the screen says so', () => {
    assert.equal(deckNameOf(NO_DECK_NAMES), null);
    assert.deepEqual([joinNames(['A']), joinNames(['A', 'B']), joinNames(['A', 'B', 'C'])], ['A', 'A & B', 'A, B & C']);
    assert.equal(deckNameOf({ picked: ['A', 'B'], typed: '' }), 'A & B');
    assert.equal(deckNameOf({ picked: ['A', 'B'], typed: 'Example Family' }), 'Example Family');
    const long = { picked: ['x'.repeat(MAX_DECK_NAME), 'y'], typed: '' };
    assert.equal(deckNameOf(long), null);
    assert.deepEqual(deckNameLine(long), { text: DECK_NAME_TOO_LONG, problem: true });
    assert.deepEqual(deckNameLine(NO_DECK_NAMES), { text: 'No name chosen: the cover carries the date only.', problem: false });
    assert.deepEqual(checkDeckName('  Example \u2014  Family '), { ok: true, name: 'Example - Family' });
    assert.equal(checkDeckName('x'.repeat(MAX_DECK_NAME + 1)).ok, false);
  });
});

describe('the store and the deck', () => {
  const book = DECK_BOOKS[0]!();
  // CR-0062: the cover is the slide after the logo page
  const front = (d: Awaited<ReturnType<typeof deckOfBook>>): string[] => { assert.deepEqual(d.ofSlide.slice(0, 2), ['C-56', 'C-01']); return d.inv.slides[1]!.shapes.find((o) => o.name === 'C-01 cover text')!.runs.map((r) => r.text).filter((t) => t.trim() !== ''); };

  test('a name of the file only; ticks kept in the file\'s order; a new file and Remove clear them', () => {
    const store = storeOf(book, nodeWiring());
    const names = namesInFile(store.get().upload.loaded!.base);
    assert.ok(names.length > 0);
    store.dispatch({ type: 'deck-name-pick', name: 'Not In The File', on: true });
    assert.equal(store.get().deckNames, NO_DECK_NAMES);
    for (const n of [...names].reverse()) store.dispatch({ type: 'deck-name-pick', name: n, on: true });
    assert.deepEqual(store.get().deckNames.picked, names);
    store.dispatch({ type: 'deck-name-pick', name: names[0]!, on: false });
    assert.deepEqual(store.get().deckNames.picked, names.slice(1));
    store.dispatch({ type: 'deck-name-typed', name: 'Example Family' });
    assert.equal(deckPlanOf(deckInputsOf(store.get(), 'compute')!).notes['C-01'], 'The cover prints: Example Family');
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().deckNames, NO_DECK_NAMES);
  });

  test('no name chosen: the cover carries the date only, the holdings title and the file\'s title no name; there is one title page', async () => {
    const d = await deckOfBook(book, { channel: 'release' });
    assert.deepEqual(front(d), ['PORTFOLIO REVIEW', '30 September, 2026']);
    assert.ok(!d.slideIds.includes('C-02'));
    assert.equal(d.inv.core.title, 'Portfolio review');
    const titles = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-21').map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text);
    assert.ok(titles.length > 0 && titles.every((t) => /^PORTFOLIO HOLDINGS(?: \(\d+\/\d+\))?$/.test(t)), titles.join());
  });

  test('a name chosen: on the cover in capitals, in the holdings title, in the file\'s title', async () => {
    const d = await deckOfBook(book, { channel: 'release', name: 'Example Family' });
    assert.deepEqual(front(d), ['PORTFOLIO REVIEW', 'EXAMPLE FAMILY', '30 September, 2026']);
    assert.equal(d.inv.core.title, 'Example Family Portfolio review');
    const titles = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-21').map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text);
    assert.ok(titles.every((t) => t.startsWith('PORTFOLIO HOLDINGS: EXAMPLE FAMILY')), titles.join());
  });

  test('a review of several clients: each holdings table is titled with its own client, whatever the cover prints (CR-0039)', async () => {
    const family = DECK_BOOKS[2]!();
    const members = [...new Set(family.book.map((r) => String(r.client).toUpperCase()))].sort();
    assert.ok(members.length > 1);
    const d = await deckOfBook(family, { channel: 'release', name: 'Example Family' });
    const titles = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-21').map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text);
    assert.deepEqual([...new Set(titles.map((t) => t.replace(/^PORTFOLIO HOLDINGS: /, '').replace(/ \(\d+\/\d+\)$/, '')))].sort(), members);
  });
});
