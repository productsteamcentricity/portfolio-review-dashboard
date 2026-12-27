// covers: E-29 E-61
// W-186, D213 (5); W184-4: the contributors without an IRR file, from the base file's XIRRs, with the
// live slide's Market Value column
// syn-standard (tests/fixtures/make-books.ts SYNTHETIC_BOOK): every holding has a base-file XIRR. Each line is checked
// against the book: its XIRR the holding's base-file XIRR, its market value the holding's, its allocation the share
// of the family's market value.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBaseContributionsVM, BASE_XIRR_NOTE, BASE_XIRR_TEXT, contributorsVMOf, printedOnDeck } from '../../../app/src/views/returns.ts';
import { renderC24, C24_NAMES, C24_SOURCE_BASE } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

const { review } = reviewOf(nodeWiring(), fixtureById('syn-standard'));

test('without an IRR file: one scope per family, client and distributor; every line the base file\'s XIRR, with its market value', () => {
  const vm = buildBaseContributionsVM(review);
  assert.deepEqual(vm.scopes.map((s) => s.kind), ['family', ...review.clients.map(() => 'client'), ...review.distributors.map(() => 'advisor')]);
  const fam = vm.scopes[0]!;
  const total = review.holdings.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
  for (const line of fam.lines) {
    assert.equal(line.xirrSource, 'base');
    const h = review.holdings.find((x) => x.instrumentName === line.label)!;
    assert.equal(line.xirr.value.kind === 'value' && line.xirr.value.v, h.xirr.kind === 'value' && h.xirr.v, line.label);
    assert.equal(line.cmv!.display.text, (h.cmv.kind === 'value' ? h.cmv.v : 0).toFixed(2));
    assert.ok(Math.abs((line.allocation.value.kind === 'value' ? line.allocation.value.v : 0) - (h.cmv.kind === 'value' ? h.cmv.v : 0) / total * 100) < 1e-9);
  }
  // CR-0044: the gold ETF fund of funds, sixth by contribution and on the laggards list before, is in no list now: it is not ranked
  const unlisted = review.holdings.filter((h) => !fam.lines.some((l) => l.label === h.instrumentName)).map((h) => h.instrumentName);
  assert.deepEqual(unlisted, ['Sample Gold ETF Fund of Fund - Growth']);
  assert.ok(fam.notes.some((n) => /1 fund of funds that holds index funds or ETFs is not ranked/.test(n.text)), 'and a note says so');
  assert.equal(fam.unitHeader, '(Cr.)');
  assert.equal(fam.notes[0]!.id, BASE_XIRR_NOTE);
  assert.equal(fam.notes[0]!.text, BASE_XIRR_TEXT);
  assert.ok(!fam.notes.some((n) => n.id === 'reconcile-d13'), 'no reconcile note without flows');
  assert.equal(printedOnDeck(fam.notes[0]!, fam), false, 'the slide says it in its own source sentence');
  assert.equal(contributorsVMOf(null, review), contributorsVMOf(null, review), 'once per review');
});

test('C-24 drawn from it: the Market Value column, and "as given in the portfolio file" on the face', async () => {
  const fam = buildBaseContributionsVM(review).scopes[0]!;
  const { inv } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
  const s = inv.slides[0]!;
  const t = s.tables.find((x) => x.name === C24_NAMES.table('contributors'))!;
  const first = fam.lists[0]!.rows[0]!;
  assert.deepEqual(t.rows[2]!.cells.map((c) => c.text), [first.label, first.cmv!.display.text, first.allocation.display.text, first.xirr.display.text, first.contribution.display.text.replace(' pp', '%')]);
  const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text.replace(/\s+/g, ' ');
  assert.ok(foot.includes(C24_SOURCE_BASE), foot);
  assert.ok(!foot.includes('transactions file'), foot);
});
