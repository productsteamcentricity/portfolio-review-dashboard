// covers: E-61 AC-20 (C-24 Contributors and laggards: the D11 note naming the holdings whose XIRR comes from the base file).
// D89, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it; it revises D88 and
// D87 (2); background D11): on the slide the note keeps the scope's true count N and names k holdings (W-141, D108 as
// revised by D111: the largest by current market value first), then "and K other holdings" (D104; K = N - k); k is set
// once per scope, the largest k up to five that fits beside the scope's worst-case protected footnote sentences (W-141:
// the method sentence with its caveat among them), never below one; N at most k prints the full list without "(D11)".
// Every C-24 page of a scope carries the same note; it stays protected on the slide's face (W-56c N1 not reversed).
// The screen and the workbook keep naming all N. The ticket check TC-17's numbers: 14 holdings, one covered, long names,
// 12 one-row pages become 1 page with k = 3; an adviser-like scope with N = 4: 6 pages become 1.
// Synthetic families only (names "Sample ... Fund"); every deck is read back through the project's own readers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LoadedIrrFile } from '../../../app/src/ingest/load-irr.ts';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import {
  buildReturnsVM, HOLDINGS_WITHOUT_FLOWS_NOTE, holdingsWithoutFlowsLargestFirst, holdingsWithoutFlowsNames, holdingsWithoutFlowsText,
} from '../../../app/src/views/returns.ts';
import { fiveThenMore } from '../../../app/src/views/performance.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { plural } from '../../../app/src/views/format.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C24_NAMES, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { withLaggards } from '../../helpers/laggard-benchmarks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, deckOf } from './sheet-deck.ts';

const SRC = 'd'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 1)!;
const D11 = HOLDINGS_WITHOUT_FLOWS_NOTE;
const LISTS = ['contributors', 'laggards', 'drags'] as const;
const opts = { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
function holding(id: string, name: string, cmv: number, x: number, client = 'cl_A', dist: string | null = null): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: client === 'cl_A' ? 'Sample Client A' : 'Sample Client B', clientId: client,
    distributorLabel: dist === null ? null : (dist === 'd_1' ? 'Sample Dist One' : 'Sample Dist Two'), distributorId: dist, accountId: `ac_${id}`,
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity',
    amcLabel: null, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(name: string, days: number, amount: number, client = 'cl_A', dist: string | null = null): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: client === 'cl_A' ? 'Sample Client A' : 'Sample Client B', clientId: client,
    accountLabel: null, instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds',
    categoryLabel: null, benchmarkLabel: null, distributorLabel: dist === null ? null : (dist === 'd_1' ? 'Sample Dist One' : 'Sample Dist Two'),
    distributorId: dist, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount, price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null,
    rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const TREES = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gingko', 'Hazel', 'Iroko', 'Juniper', 'Kauri', 'Larch', 'Maple', 'Nutmeg', 'Olive'];
/** About 14 characters, or the TC-17 long name of 55 characters. */
const nm = (i: number, long: boolean): string => (long ? `Sample ${TREES[i]} Opportunities Fund - Regular Plan - Growth` : `Sample Fund ${String(i + 1).padStart(2, '0')}`);

/** One client, N holdings; the IRR file covers none of them (one redeemed instrument only) or only the first. */
function family(N: number, long: boolean, cover: 'none' | 'one'): ReturnsScopeVM {
  const holdings = withLaggards(Array.from({ length: N }, (_, i) => holding(`h${i}`, nm(i, long), 1 + (N - i) * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7))), cover === 'one' ? ['h0'] : []);
  const fund: Any[] = [];
  if (cover === 'one') fund.push(tx(holdings[0].instrumentName, 0, -1000), tx(holdings[0].instrumentName, 365, 1050));
  else fund.push(tx('Sample Redeemed Fund', 0, -1000), tx('Sample Redeemed Fund', 365, 1100));
  const review: Any = { clients: [{ id: 'cl_A', label: 'Sample Client A', displayLabel: null }], distributors: [], holdings, asOn: { kind: 'value', v: D0 + 900 } };
  const bench: Any[] = cover === 'one' && N > 5 ? [tx(holdings[0].instrumentName, 0, -1000), tx(holdings[0].instrumentName, 365, 1200)].map((t) => ({ ...t, side: 'bench' })) : [];
  const vm = buildReturnsVM(returnsForReview(review, { sourceId: SRC, fund, bench, hasDistributor: false } as Any), review);
  return vm.scopes.find((s) => s.kind === 'family')!;
}

/** The scope as base 0a6a5b0 rendered it: its D11 note without the names it was built from (C-24 then keeps the full note). */
const today = (s: ReturnsScopeVM): ReturnsScopeVM => ({ ...s, notes: s.notes.map((x) => (x.id === D11 ? { id: x.id, text: x.text } : x)) });

const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const rowsOn = (s: Slide): number => LISTS.reduce((a, id) => a + ((s.tables.find((t) => t.name === C24_NAMES.table(id))?.rows.length ?? 1) - 1), 0);
const listLines = (slides: readonly Slide[]): string[][] =>
  LISTS.map((id) => slides.flatMap((s) => s.tables.find((t) => t.name === C24_NAMES.table(id))?.rows.slice(1).map((r) => r.cells.map((c) => c.text).join('|')) ?? []));
async function render(scope: ReturnsScopeVM) {
  const { bytes, inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  return { bytes, slides: inv.slides, pages: result.pages, rows: inv.slides.map(rowsOn), foots: inv.slides.map(foot), notes: inv.slides.map((s) => s.notes) };
}
const namesOf = (s: ReturnsScopeVM): readonly string[] => holdingsWithoutFlowsNames(s.notes.find((x) => x.id === D11)!)!;
/** The capped note written out by hand from its parts (the template of views/returns.ts, the tail of fiveThenMore). */
// W-141 re-pin (D104, D111: "and K other holdings", no "(D11)" on the slide; the Moderator's decisions under the owner's
// delegation of 10 Dec 2026): the deck form of the note.
const capped = (names: readonly string[], k: number): string =>
  `${names.length} holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${names.slice(0, k).join(', ')} and ${names.length - k} ${names.length - k === 1 ? 'other holding' : 'other holdings'}.`;
const DECK = { deck: true } as const;

test('(a) TC-17: 14 holdings, 55-character names, one covered: 12 one-row pages become 1 page of 12 rows; the note names 2 of 13, "and 11 other holdings" (W-141: k gives way to the caveat)', async () => {
  const s = family(14, true, 'one');
  const names = namesOf(s);
  assert.equal(names.length, 13, 'N is the scope\'s count');
  assert.deepEqual(names, Array.from({ length: 13 }, (_, i) => nm(i + 1, true)), 'the base file\'s order');
  const before = await render(today(s));
  assert.deepEqual([before.pages, before.rows], [11, [2, ...Array(10).fill(1)]], 'without the short note: 11 pages, ten of one row (CR-0036: the laggards are the lines furthest behind their benchmark)');
  const after = await render(s);
  assert.deepEqual([after.pages, after.rows], [1, [12]]);
  // W-141 re-pin: k was 3 at base; the protected caveat takes the room of one name (k = 2). Value order = file order here
  // (cmv falls along the file).
  const note = capped(names, 2);
  assert.equal(note, `13 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${nm(1, true)}, ${nm(2, true)} and 11 other holdings.`);
  assert.ok(after.foots[0]!.includes(note), after.foots[0]);
  assert.ok(after.foots[0]!.includes('Contribution in percentage points: allocation x XIRR (an approximation, not an attribution).'), 'the caveat on the face');
  assert.ok(!after.notes[0]!.includes(nm(4, true)), 'the full list is not in the slide notes either');
  assert.deepEqual(listLines(after.slides), listLines(before.slides), 'every row, its figures and the order of each list unchanged');
  assertContentArea(after.slides[0]!);
  assert.equal(holdingsWithoutFlowsText(names, 2, { ...DECK, order: names }), note);
});

test('(b) the same family, the IRR file covering none: k = 3 (5 at base: the caveat now stays on the face), "14 holdings ... and 11 other holdings", 1 page', async () => {
  const s = family(14, true, 'none');
  const names = namesOf(s);
  assert.equal(names.length, 14);
  const after = await render(s);
  assert.equal(after.pages, 1);
  assert.ok(after.foots[0]!.includes(capped(names, 3)), after.foots[0]);
  assert.ok(after.foots[0]!.includes('(an approximation, not an attribution).') && !after.notes[0]!.includes('(an approximation'), 'the caveat on the face, not in the slide notes');
  // W-141 re-pin: no longer the performance slide's "and K more" (fiveThenMore) but D104's "and K other holdings".
  assert.ok(!after.foots[0]!.includes(fiveThenMore(names)));
});

test('(c) an adviser-like scope with N = 4 (a line with both kinds, long names): 6 pages become 1', async () => {
  // Client A holds 12 instruments through two distributors; client B holds instruments 0 to 5 through the first. Flows
  // exist for client A's instruments 0 to 3 only. The second distributor's scope: A's odd instruments.
  const holdings: Any[] = [];
  for (let i = 0; i < 12; i++) holdings.push(holding(`a${i}`, nm(i, true), 1 + (12 - i) * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7), 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'));
  for (let i = 0; i < 6; i++) holdings.push(holding(`b${i}`, nm(i, true), 0.5 + (6 - i) * 0.1, 7, 'cl_B', 'd_1'));
  const fund: Any[] = [];
  for (let i = 0; i < 4; i++) fund.push(tx(nm(i, true), 0, -1000, 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'), tx(nm(i, true), 365, 1100, 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'));
  const review: Any = {
    clients: [{ id: 'cl_A', label: 'Sample Client A', displayLabel: null }, { id: 'cl_B', label: 'Sample Client B', displayLabel: null }],
    distributors: [{ id: 'd_1', label: 'Sample Dist One' }, { id: 'd_2', label: 'Sample Dist Two' }], holdings: withLaggards(holdings, []), asOn: { kind: 'value', v: D0 + 900 },
  };
  const vm = buildReturnsVM(returnsForReview(review, { sourceId: SRC, fund, bench: [], hasDistributor: true } as Any), review);
  const four = vm.scopes.filter((s) => s.kind !== 'family' && s.notes.some((x) => x.id === D11) && namesOf(s).length === 4);
  assert.ok(four.length > 0, 'a scope with four such holdings');
  for (const s of four) {
    const before = await render(today(s));
    const after = await render(s);
    assert.deepEqual([before.pages, before.rows], [6, [2, 1, 1, 1, 1, 1]], 'today: 6 pages, five of one row');
    assert.equal(after.pages, 1, s.pickerLabel);
    const names = namesOf(s);
    const k = [3, 2, 1].find((x) => after.foots[0]!.includes(capped(holdingsWithoutFlowsLargestFirst(s.notes.find((y) => y.id === D11)!)!, x)));
    assert.ok(k !== undefined, after.foots[0]);
    assert.deepEqual(listLines(after.slides), listLines(before.slides));
  }
});

test('(d) N at most k: short names, N = 3: the full list in the base file\'s order, without (D11) (W-141 re-pin, D111)', async () => {
  const s = family(4, false, 'one');
  assert.equal(namesOf(s).length, 3);
  const before = await render(today(s));
  const after = await render(s);
  assert.equal(after.foots[0], 'Portfolio as on 30 Sep 2026. Family. Contribution in percentage points: allocation x XIRR (an approximation, not an attribution). Contributions cover 4 holdings; none is left out. XIRR: computed from the transactions file, except a figure marked b, which uses the portfolio file\'s XIRR for its holdings without flows. 3 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file\'s XIRR: Sample Fund 02, Sample Fund 03, Sample Fund 04. More notes in the slide notes.');
  // W-115c re-pin (D126 (3), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the
  // reconcile note is not printed on a deck, so it left this footnote.
  // The ids gone, the whole footnote now fits its two lines (at base the D13 sentence went to the slide notes).
  // Without the names on the note (no shortening possible) the slide is the same: only "(D11)" left the text.
  // W-163 (D189 U5, U6, U8): the note carries its names, so the slide prints its deck form; the note without names (`today`) prints
  // the screen's text without "(D11)". The pages are the same but for those words.
  const words = (x: string): string => x.replace('of this scope', 'of this portfolio').replace('the base file&apos;s XIRR', 'the portfolio file&apos;s XIRR').replace("the base file's XIRR", "the portfolio file's XIRR");
  assert.deepEqual(after.slides.map((x) => x.xml), before.slides.map((x) => words(x.xml)));
});

test('(e) a scope over several pages: every C-24 page with a base-XIRR line carries the same capped note; the AC-20 package checks pass', async () => {
  // Very long synthetic names wrap the rows, so the lists run over several pages by height alone.
  const s = family(14, true, 'one');
  const long = (t: string): string => `${t} ${'Sample Long Wording '.repeat(6)}`.trim();
  const tall: ReturnsScopeVM = { ...s, lists: s.lists.map((l) => ({ ...l, rows: l.rows.map((r) => ({ ...r, label: long(r.label) })) })) };
  const r = await render(tall);
  assert.ok(r.pages > 1, `several pages (${r.pages})`);
  const withNote = r.foots.filter((f) => f.includes("the portfolio file's XIRR: "));
  assert.ok(withNote.length > 1);
  const form = (f: string): string => f.slice(f.indexOf('13 holdings'), f.indexOf(' other holdings.', f.indexOf('13 holdings')) + 16);
  assert.equal(new Set(withNote.map(form)).size, 1, 'the same note on every page');
  assert.ok(withNote.every((f) => f.includes(capped(namesOf(s), 2))));
  assert.ok(r.foots.every((f, i) => r.rows[i] === 0 || f.includes('(an approximation, not an attribution).')), 'the caveat on every page with a row');
  for (const n of r.notes) assert.ok(!n.includes(nm(5, true)), 'never the full list in the slide notes');
  for (const sl of r.slides) assertContentArea(sl);
  assert.deepEqual(faultLines(packageFaults(readPackage(r.bytes))), [], 'AC-20 package checks');
});

test('(f) N = 1: the singular note on the screen untouched; on the slide without (D11) only (W-141 re-pin, D111)', async () => {
  const s = family(2, true, 'one');
  const n = s.notes.find((x) => x.id === D11)!;
  assert.equal(n.text, `1 holding of this scope has no flow in the transactions file, so its contribution uses the base file's XIRR: ${nm(1, true)}.`);
  const before = await render(today(s));
  const after = await render(s);
  // W-163 (D189 U5, U6, U8): the same pages but for the deck words of the named note
  const words = (x: string): string => x.replace('of this scope', 'of this portfolio').replace('the base file&apos;s XIRR', 'the portfolio file&apos;s XIRR').replace("the base file's XIRR", "the portfolio file's XIRR");
  assert.deepEqual(after.slides.map((x) => x.xml), before.slides.map((x) => words(x.xml)));
  assert.ok(after.foots[0]!.includes(`1 holding of this portfolio has no flow in the transactions file, so its contribution uses the portfolio file's XIRR: ${nm(1, true)}.`), after.foots[0]);
});

test('(g) the screen and the workbook keep naming all N: the note\'s text is today\'s template, the workbook byte-identical', () => {
  const s = family(14, true, 'one');
  const n = s.notes.find((x) => x.id === D11)!;
  const names = namesOf(s);
  // base 0a6a5b0's template, written out by hand
  assert.equal(n.text, `${plural(13, 'holding of this scope has', 'holdings of this scope have')} no flow in the transactions file, so their contributions use the base file's XIRR: ${names.join(', ')}.`);
  assert.equal(holdingsWithoutFlowsText(names), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 13), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 99), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 0, DECK), capped(names, 1), 'never fewer than one name');
  // A fund name holding a comma is never split: the names travel with the note.
  assert.equal(holdingsWithoutFlowsText(['Sample Fund, Series A', 'Sample Fund B'], 1), '2 holdings of this scope have no flow in the transactions file, so their contributions use the base file\'s XIRR: Sample Fund, Series A and 1 other holding.');
  // The workbook from the real fixtures, with the names on the note and without them (base 0a6a5b0's note): the same bytes.
  const w = nodeWiring();
  const { review, vm } = reviewOf(w, fixtureById('syn-standard'));
  const loaded = w.loadIrrFile!(irrFixtures().find((f) => f.id === 'irr-standard')!.bytes, 'irr-standard.xlsx') as LoadedIrrFile;
  const rvm = buildReturnsVM(returnsForReview(review, loaded.irr), review, { source: { ...loaded.source, stage: 'review' } });
  assert.ok(rvm.scopes.some((x) => x.notes.some((y) => y.id === D11)), 'the fixture has a D11 note');
  const stripped = { ...rvm, scopes: rvm.scopes.map(today) };
  assert.deepEqual(buildOverviewWorkbook(workbookInputFrom(review, vm, rvm)), buildOverviewWorkbook(workbookInputFrom(review, vm, stripped)));
});
