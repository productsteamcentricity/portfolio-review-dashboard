// covers: E-61 AC-20 (C-24 Contributors and laggards: what its footnote says, and no decision id on the slide or the screen).
// CR-0039 (the owner's brief of 26 Dec 2026): one slide a scope; the footnote says the date, the scope, how a contribution is
// worked out and where the XIRR comes from, in at most two lines, and nothing goes to the slide notes. The note naming the
// holdings without transactions, its order by value (D108, D111) and its short forms stay with the view-model and the screen.
// Synthetic families only (names "Sample ... Fund"); every deck is read back through the project's own readers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import {
  buildReturnsVM, HOLDINGS_WITHOUT_FLOWS_NOTE, holdingsWithoutFlowsLargestFirst, holdingsWithoutFlowsNames, holdingsWithoutFlowsText, ROWS_NOTE,
} from '../../../app/src/views/returns.ts';
import { rowsKindNote, withoutImplied } from '../../../app/src/views/note-mark.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { CHROME, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { C24_BASIS, C24_FOLIOS, C24_METHOD, C24_NAMES, C24_SOURCE_BASE, C24_SOURCE_MIXED, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { withLaggards } from '../../helpers/laggard-benchmarks.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { deckOf } from './sheet-deck.ts';

const SRC = 'f'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 1)!;
const D11 = HOLDINGS_WITHOUT_FLOWS_NOTE;
const LISTS = ['contributors', 'laggards'] as const;
const opts = { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' };
const IDS = /\((?:D\d+|E-\d+|OD-\d+)\)/g;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
function holding(id: string, name: string, cmv: number | null, x: number, client = 'cl_A', dist: string | null = null): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: client === 'cl_A' ? 'Sample Client A' : 'Sample Client B', clientId: client,
    distributorLabel: dist === null ? null : (dist === 'd_1' ? 'Sample Dist One' : 'Sample Dist Two'), distributorId: dist, accountId: `ac_${id}`,
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity',
    amcLabel: null, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: cmv === null ? missing(STATUS.NOT_AVAILABLE, 'n') : present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P),
    bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'), holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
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
const WORDS = ['Alder', 'Birch', 'Cedar', 'Holly', 'Larch', 'Maple', 'Olive', 'Hazel', 'Rowan', 'Aspen', 'Ebony', 'Lotus', 'Mango', 'Peach', 'Lemon',
  'Guava', 'Cocoa', 'Thyme', 'Basil', 'Sorrel', 'Poplar', 'Willow', 'Spruce', 'Laurel', 'Myrtle', 'Cherry', 'Walnut', 'Juniper', 'Cypress', 'Redwood'];
const nm = (i: number, long: boolean): string => (long ? `Sample ${WORDS[i]} Opportunities Fund - Regular Plan - Growth` : `Sample ${WORDS[i]} Fund`);
const ONE_CLIENT = [{ id: 'cl_A', label: 'Sample Client A', displayLabel: null }];
const TWO_CLIENTS = [...ONE_CLIENT, { id: 'cl_B', label: 'Sample Client B', displayLabel: null }];
function scopesOf(book: Any[], fund: Any[], clients: Any[] = ONE_CLIENT, hasDistributor = false): ReturnsScopeVM[] {
  // the one covered line of a family is behind its own benchmark flows, so it is among the laggards beside the b lines
  const covered = hasDistributor || book.length <= 5 ? [] : book.filter((h) => fund.some((t) => t.instrumentName === h.instrumentName));
  const holdings = withLaggards(book, covered.map((h) => h.id));
  const bench = covered.flatMap((h) => [tx(h.instrumentName, 0, -1000), tx(h.instrumentName, 365, 1200)]).map((t) => ({ ...t, side: 'bench' }));
  const review: Any = {
    clients, distributors: hasDistributor ? [{ id: 'd_1', label: 'Sample Dist One' }, { id: 'd_2', label: 'Sample Dist Two' }] : [], holdings,
    asOn: { kind: 'value', v: D0 + 900 },
  };
  return buildReturnsVM(returnsForReview(review, { sourceId: SRC, fund, bench, hasDistributor } as Any), review).scopes;
}
const redeemedOnly = (): Any[] => [tx('Sample Redeemed Fund', 0, -1000), tx('Sample Redeemed Fund', 365, 1100)];
/** TC-19's shapes: N base-XIRR holdings; 'one' adds a first holding the IRR file covers (a mixed scope). */
function family(N: number, long: boolean, cover: 'none' | 'one'): ReturnsScopeVM {
  const total = cover === 'one' ? N + 1 : N;
  const holdings = Array.from({ length: total }, (_, i) => holding(`h${i}`, nm(i, long), 1 + (total - i) * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7)));
  const fund = cover === 'one' ? [tx(holdings[0].instrumentName, 0, -1000), tx(holdings[0].instrumentName, 365, 1050)] : redeemedOnly();
  return scopesOf(holdings, fund).find((s) => s.kind === 'family')!;
}
/** TC-19's two-client, two-distributor review: client A 16 instruments over both distributors, client B 10 through the first; flows for A's 0 to 2. */
function multi(): ReturnsScopeVM[] {
  const holdings: Any[] = [];
  for (let i = 0; i < 16; i++) holdings.push(holding(`a${i}`, nm(i, true), 1 + (16 - i) * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7), 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'));
  for (let i = 0; i < 10; i++) holdings.push(holding(`b${i}`, nm(16 + i, true), 0.5 + (10 - i) * 0.1, 7 + (i % 3), 'cl_B', 'd_1'));
  const fund: Any[] = [];
  for (let i = 0; i < 3; i++) fund.push(tx(nm(i, true), 0, -1000, 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'), tx(nm(i, true), 365, 1100, 'cl_A', i % 2 === 0 ? 'd_1' : 'd_2'));
  return scopesOf(holdings, fund, TWO_CLIENTS, true);
}

const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const rowsOn = (s: Slide): number => LISTS.reduce((a, id) => a + ((s.tables.find((t) => t.name === C24_NAMES.table(id))?.rows.length ?? 2) - 2), 0);
async function render(scope: ReturnsScopeVM) {
  const { bytes, inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  return { bytes, slides: inv.slides, pages: result.pages, rows: inv.slides.map(rowsOn), foots: inv.slides.map(foot), notes: inv.slides.map((s) => s.notes) };
}
const noteOf = (s: ReturnsScopeVM) => s.notes.find((x) => x.id === D11)!;
const lines = (t: string): number => cambria.lines(t, typeSize('footnote'), false, CHROME.footnote.w);

test('(1) every scope is one slide, its footnote the date, the scope, the basis of the laggards (CR-0072), the method and the source of the XIRR, in two lines; no slide notes', async () => {
  for (const [scope, source] of [[family(9, true, 'one'), C24_SOURCE_MIXED], [family(30, true, 'none'), C24_SOURCE_BASE], ...multi().map((s) => [s, null] as const)] as Array<[ReturnsScopeVM, string | null]>) {
    const r = await render(scope);
    assert.equal(r.pages, 1, scope.pickerLabel);
    assert.equal(r.rows[0], LISTS.reduce((a, id) => a + scope.lists.find((l) => l.id === id)!.rows.length, 0));
    const f = r.foots[0]!, behind = scope.lists.find((l) => l.id === 'laggards')!;
    assert.ok(f.startsWith(`Portfolio as on 30 Sep 2026. ${scope.kind === 'family' ? '' : `${scope.pickerLabel}. `}${behind.rows.length > 0 ? `${C24_BASIS[behind.basis!]} ` : ''}${C24_METHOD} ${[scope.notRankedText, scope.laggardsNotRankedText].filter(Boolean).map((x) => `${x} `).join('')}XIRR: `), f);
    if (source) assert.ok(f.endsWith(source), f);
    assert.ok(lines(f) <= FOOTNOTE_LINES && !f.includes('Fund'), f);
    assert.deepEqual(r.notes, ['']);
    // the screen keeps the note with every name
    const note = scope.notes.find((x) => x.id === D11);
    if (note) for (const x of holdingsWithoutFlowsNames(note)!) assert.ok(note.text.includes(x));
  }
});

test('(1b) KI-490, CR-0072: with every note the slide can have, the caveat stands, and so does what a printed figure needs; a count or the source gives way', async () => {
  const on = '30 Sep 2026, the valuation date implied by the base file'; // the longest form of the date
  for (const marks of [['annual', 'absolute'], ['absolute'], ['annual'], []] as const) for (const several of [true, false]) {
    const s = structuredClone(multi().find((x) => x.kind === 'client')!) as ReturnsScopeVM;
    s.notes = [...(['annual', 'absolute'] as const).map((k) => ({ id: `${ROWS_NOTE}-${k}`, text: rowsKindNote(k, on, 'Fund A, Fund B') }))];
    s.notRankedText = '1 holding without a positive market value is not ranked. Contributors: 2 holdings without an XIRR are not ranked.';
    s.laggardsNotRankedText = 'Laggards: 1 liquid or overnight fund, 2 index funds or ETFs and 3 lines with no such figure are not ranked.';
    const contributors = s.lists.find((l) => l.id === 'contributors')!.rows;
    marks.forEach((m, i) => { contributors[i]!.xirr.display.marker = m; });
    if (several) contributors[2]!.xirr.display.text = '11.80% / 9.10%';
    const f = (await render(s)).foots[0]!, note = (k: 'annual' | 'absolute', who: string): string => rowsKindNote(k, on, who).replaceAll('base file', 'portfolio file');
    // one kind: the marked figures; two: the shorter list by name, the rest as the others; the second note points at the first for the rows and the date
    const must = ['Portfolio as on 30 Sep 2026.', `${s.pickerLabel}.`, ...(marks.length > 1 ? [note('annual', 'the others marked'), `* Absolute return (held under one year), and its benchmark the same way, from the same rows and date: ${contributors[1]!.label}.`]
      : marks.map((k) => note(k, 'the marked figures'))),
      C24_BASIS.xirr, ...(several ? [C24_FOLIOS] : []), C24_METHOD];
    // where two kinds are marked, what the date is implied by gives way before the caveat
    if (marks.length > 1 && several) must[2] = withoutImplied(must[2]!);
    assert.ok(f.startsWith(must.join(' ')), `${marks.join('')} ${several}: ${f}`);
    assert.ok(lines(f) <= FOOTNOTE_LINES);
  }
});

test('(2) the view-model\'s order: cmv 1, 9, 3, 9, 7, 2, 5, 4 Cr: the 9 first in the file, the other 9, then 7; a missing value last; the screen keeps the file\'s order', () => {
  const cmv = [1, 9, 3, 9, 7, 2, 5, 4];
  const holdings = cmv.map((c, i) => holding(`h${i}`, nm(i, true), c, 6 + i));
  const s = scopesOf(holdings, redeemedOnly()).find((x) => x.kind === 'family')!;
  const note = noteOf(s);
  const names = holdingsWithoutFlowsNames(note)!;
  const order = holdingsWithoutFlowsLargestFirst(note)!;
  assert.deepEqual(names, cmv.map((_, i) => nm(i, true)), 'the base file\'s order on the note');
  assert.deepEqual(order, [1, 3, 4, 6, 7, 2, 5, 0].map((i) => nm(i, true)), 'value descending, the tie at 9 in file order');
  assert.equal(holdingsWithoutFlowsText(names, 3, { order, deck: true }),
    `8 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${nm(1, true)}, ${nm(3, true)}, ${nm(4, true)} and 5 other holdings.`);
  // The screen's (and the workbook's) note: every name, in the file's order, with its id: today's text.
  assert.equal(note.text, `8 holdings of this scope have no flow in the transactions file, so their contributions use the base file's XIRR: ${names.join(', ')}.`);
  // A holding with no value figure is never named before one with a figure (a negative value comes after the positives).
  const m = scopesOf([holding('m0', nm(10, false), null, 6), holding('m1', nm(11, false), -2, 7), holding('m2', nm(12, false), 1, 8)], redeemedOnly())
    .find((x) => x.kind === 'family')!;
  assert.deepEqual(holdingsWithoutFlowsLargestFirst(noteOf(m)), [nm(12, false), nm(11, false), nm(10, false)]);
  assert.deepEqual(holdingsWithoutFlowsNames(noteOf(m)), [nm(10, false), nm(11, false), nm(12, false)]);
});

test('(3) the words: K = 1 "and 1 other holding", K = 2 "and 2 other holdings"; N at most k: the full list in the file\'s order without (D11)', () => {
  const names = ['Sample A Fund', 'Sample B Fund', 'Sample C Fund'];
  const order = ['Sample C Fund', 'Sample A Fund', 'Sample B Fund'];
  const lead = '3 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file\'s XIRR: ';
  assert.equal(holdingsWithoutFlowsText(names, 2, { order, deck: true }), `${lead}Sample C Fund, Sample A Fund and 1 other holding.`);
  assert.equal(holdingsWithoutFlowsText(names, 1, { order, deck: true }), `${lead}Sample C Fund and 2 other holdings.`);
  assert.equal(holdingsWithoutFlowsText(names, 3, { order, deck: true }), `${lead}Sample A Fund, Sample B Fund, Sample C Fund.`);
});

test('(4) no decision or parity id on the slide or on the screen; a list with no line says so', async () => {
  // All lines negative (E-29), a redeemed instrument (OD-4), a client only in the transactions file (OD-4), flows without
  // a distributor (E-142), no reconcile rule (D13), base-XIRR holdings (D11).
  const hs = [0, 1, 2, 3].map((i) => holding(`h${i}`, nm(i, false), 1 + i, -3 - i, 'cl_A', 'd_1'));
  hs.push(holding('hc', 'Sample Covered Fund', 0.5, -2, 'cl_A', 'd_1'));
  const fund = [
    tx('Sample Covered Fund', 0, -1000, 'cl_A', 'd_1'), tx('Sample Covered Fund', 365, 950, 'cl_A', 'd_1'),
    tx('Sample Redeemed Fund', 0, -1000, 'cl_A', null), tx('Sample Redeemed Fund', 365, 900, 'cl_A', null),
    tx('Sample Other Fund', 0, -500, 'cl_B', 'd_1'), tx('Sample Other Fund', 365, 520, 'cl_B', 'd_1'),
  ];
  const s = scopesOf(hs, fund, ONE_CLIENT, true).find((x) => x.kind === 'family')!;
  const ids = new Set(s.notes.flatMap((n) => n.text.match(IDS) ?? []));
  assert.deepEqual([...ids], [], 'no id on the screen either');
  assert.equal(s.lists.find((l) => l.id === 'contributors')!.emptyText, 'No line contributes positively, so no line is called a contributor.');
  const r = await render(s);
  const text = [...r.foots, ...r.notes, ...r.slides.flatMap((x) => [...x.shapes.map((o) => o.text ?? ''), ...x.tables.flatMap((t) => t.rows.flatMap((c) => c.cells.map((y) => y.text)))])].join(' ');
  assert.deepEqual(text.match(IDS), null, 'no id on the slide');
  assert.ok(text.includes('No line has contributed positively since purchase (XIRR), so no line is called a contributor.')); // CR-0058: the slide names the basis
  assert.deepEqual(faultLines(packageFaults(readPackage(r.bytes))), [], 'AC-20 package checks');
});
