// covers: E-61 AC-20 (C-24 Contributors and laggards: the method caveat on the face, the shortened D11 note's order and
// words, no decision id on the slide).
// W-141: D108 as revised by D111, and D104, the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can
// overturn each; the ticket check TC-19's three amendments bind): (1) "Contribution in percentage points: allocation x
// XIRR (an approximation, not an attribution)." stays on the face of every page that shows a contribution: the shortened
// note's k gives way to it; (2) the shortened note names the largest holdings by current market value first, a missing
// value last, ties in the base file's order (the screen and the workbook keep the file's order and every name); (3) "and K
// other holdings", "and 1 other holding"; (4) "(D11)", "(D13)", "(E-142)", "(OD-4)" and "(E-29)" leave the slide and its
// slide notes (the screen keeps them); (5) W-141b, D114: when even one name does not fit, the note gives the count alone.
// Synthetic families only (names "Sample ... Fund"); every deck is read back through the project's own readers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import {
  buildReturnsVM, deckNoteText, printedOnDeck, HOLDINGS_WITHOUT_FLOWS_NOTE, holdingsWithoutFlowsLargestFirst, holdingsWithoutFlowsNames, holdingsWithoutFlowsText,
} from '../../../app/src/views/returns.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { CHROME, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { C24_NAMES, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { withLaggards } from '../../helpers/laggard-benchmarks.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { deckOf } from './sheet-deck.ts';

const SRC = 'f'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 1)!;
const D11 = HOLDINGS_WITHOUT_FLOWS_NOTE;
const LISTS = ['contributors', 'laggards', 'drags'] as const;
const opts = { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' };
const CAVEAT = 'Contribution in percentage points: allocation x XIRR (an approximation, not an attribution).';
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
const rowsOn = (s: Slide): number => LISTS.reduce((a, id) => a + ((s.tables.find((t) => t.name === C24_NAMES.table(id))?.rows.length ?? 1) - 1), 0);
async function render(scope: ReturnsScopeVM) {
  const { bytes, inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  return { bytes, slides: inv.slides, pages: result.pages, rows: inv.slides.map(rowsOn), foots: inv.slides.map(foot), notes: inv.slides.map((s) => s.notes) };
}
const noteOf = (s: ReturnsScopeVM) => s.notes.find((x) => x.id === D11)!;
const othersOf = (f: string): number | null => {
  const m = f.match(/ and (\d+) other holdings?\./);
  return m ? Number(m[1]) : null;
};
const lines = (t: string): number => cambria.lines(t, typeSize('footnote'), false, CHROME.footnote.w);

test('(1) the caveat stays on the face of every page with a contribution: adviser 1, long N9 mixed, long N30; pages and rows as at base, K one higher', async () => {
  const adviser = multi().find((s) => s.pickerLabel === 'Adviser: Sample Dist One')!;
  // [scope, pages, rows per page, N, K]: hand-counted from TC-19's runs at base (pages, rows and N the same; K one lower there).
  const cases: Array<[ReturnsScopeVM, number, number[], number, number]> = [
    [adviser, 1, [12], 16, 14],
    [family(9, true, 'one'), 1, [12], 9, 7],
    // W-163 (D192): the longer words "portfolio file" leave room for one name fewer, so the note counts one more other holding: N30 26 -> 27.
    // W-186 (D213 (5), W184-4): the Market Value column's head takes two lines, so the sixteenth line goes to a second page.
    [family(30, true, 'none'), 2, [15, 1], 30, 27],
  ];
  for (const [s, pages, rows, N, K] of cases) {
    const r = await render(s);
    assert.deepEqual([r.pages, r.rows], [pages, rows], s.pickerLabel);
    assert.equal(holdingsWithoutFlowsNames(noteOf(s))!.length, N);
    r.foots.forEach((f, i) => { if (r.rows[i]! > 0) assert.ok(f.includes(CAVEAT), f); });
    for (const n of r.notes) assert.ok(!n.includes('(an approximation, not an attribution)'), 'not in the slide notes');
    assert.equal(othersOf(r.foots[0]!), K, r.foots[0]);
    assert.ok(r.foots[0]!.includes(`${N} holdings of this portfolio have no flow`), 'the true count N');
  }
  // Adviser 1, pasted (the two largest by value: Larch 2.2 Cr, Olive 2.0 Cr; base named the same two, "and 13 more").
  const r = await render(adviser);
  assert.equal(r.foots[0], `Portfolio as on 30 Sep 2026. ${CAVEAT} XIRR: computed from the transactions file, except a figure marked b, which uses the portfolio file's XIRR for its holdings without flows. 16 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${nm(4, true)}, ${nm(6, true)} and 14 other holdings. More notes in the slide notes.`);
});

test('(2) the order: cmv 1, 9, 3, 9, 7, 2, 5, 4 Cr: the 9 first in the file, the other 9, then 7; a missing value last; the screen keeps the file\'s order', async () => {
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
  // The slide: whatever k fits, it names the first k of the value order.
  const r = await render(s);
  const K = othersOf(r.foots[0]!)!;
  assert.ok(K > 0 && K < 8, r.foots[0]);
  assert.ok(r.foots[0]!.includes(`XIRR: ${order.slice(0, 8 - K).join(', ')} and ${K} other holding`), r.foots[0]);
  // A holding with no value figure is never named before one with a figure (a negative value comes after the positives).
  const m = scopesOf([holding('m0', nm(10, false), null, 6), holding('m1', nm(11, false), -2, 7), holding('m2', nm(12, false), 1, 8)], redeemedOnly())
    .find((x) => x.kind === 'family')!;
  assert.deepEqual(holdingsWithoutFlowsLargestFirst(noteOf(m)), [nm(12, false), nm(11, false), nm(10, false)]);
  assert.deepEqual(holdingsWithoutFlowsNames(noteOf(m)), [nm(10, false), nm(11, false), nm(12, false)]);
});

test('(3) the words: K = 1 "and 1 other holding", K = 2 "and 2 other holdings"; N at most k: the full list in the file\'s order without (D11)', async () => {
  const names = ['Sample A Fund', 'Sample B Fund', 'Sample C Fund'];
  const order = ['Sample C Fund', 'Sample A Fund', 'Sample B Fund'];
  const lead = '3 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file\'s XIRR: ';
  assert.equal(holdingsWithoutFlowsText(names, 2, { order, deck: true }), `${lead}Sample C Fund, Sample A Fund and 1 other holding.`);
  assert.equal(holdingsWithoutFlowsText(names, 1, { order, deck: true }), `${lead}Sample C Fund and 2 other holdings.`);
  assert.equal(holdingsWithoutFlowsText(names, 3, { order, deck: true }), `${lead}Sample A Fund, Sample B Fund, Sample C Fund.`);
  // Rendered: six short-named base holdings, k = 5 fits: "and 1 other holding."
  const r = await render(family(6, false, 'none'));
  assert.ok(r.foots[0]!.includes(`XIRR: ${[0, 1, 2, 3, 4].map((i) => nm(i, false)).join(', ')} and 1 other holding.`), r.foots[0]);
});

test('(4) k is the largest that fits: the footnote holds its two lines, the same note with k + 1 names does not (V-137a F2)', async () => {
  const adviser = multi().find((s) => s.pickerLabel === 'Adviser: Sample Dist One')!;
  for (const s of [adviser, family(30, true, 'none'), family(9, true, 'one')]) {
    const r = await render(s);
    const f = r.foots[0]!;
    const note = noteOf(s);
    const names = holdingsWithoutFlowsNames(note)!;
    const order = holdingsWithoutFlowsLargestFirst(note)!;
    const k = names.length - othersOf(f)!;
    const now = holdingsWithoutFlowsText(names, k, { order, deck: true });
    assert.ok(f.includes(now), f);
    // Every sentence of this footnote is protected (as-on, method, source, the note, the pointer): it is the worst case.
    assert.ok(lines(f) <= FOOTNOTE_LINES, `${lines(f)} lines`);
    assert.ok(lines(f.replace(now, holdingsWithoutFlowsText(names, k + 1, { order, deck: true }))) > FOOTNOTE_LINES, 'k + 1 would not fit');
  }
});

test('(5) the very long name (W-141b, D114): names of 100 to 400 characters for the largest holding, mixed, all-base and N = 1: never a page of one row; the note gives the count alone when even one name does not fit', async () => {
  // D114, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it; it revises D89's
  // "never fewer than one name"). Shapes of V-139b F1: the largest base holding with the long name, the others short.
  const LONG = `Sample Zelkova Opportunities Fund - Regular Plan - Growth ${'Series Long Wording '.repeat(20)}`;
  const shape = (kind: 'mixed' | 'allbase' | 'n1', L: number): ReturnsScopeVM => {
    const hs = [holding('h0', LONG.slice(0, L).trim(), 10, 8)];
    const others = kind === 'n1' ? 0 : 7;
    for (let i = 1; i <= others; i++) hs.push(holding(`h${i}`, `Sample Fund ${String(i).padStart(2, '0')}`, 1 + i * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7)));
    if (kind === 'allbase') return scopesOf(hs, redeemedOnly()).find((x) => x.kind === 'family')!;
    hs.push(holding('hc', 'Sample Covered Fund', 0.5, 7));
    return scopesOf(hs, [tx('Sample Covered Fund', 0, -1000), tx('Sample Covered Fund', 365, 1050)]).find((x) => x.kind === 'family')!;
  };
  const N8 = "8 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR";
  const N1 = "1 holding of this portfolio has no flow in the transactions file, so its contribution uses the portfolio file's XIRR";
  // [shape, rows on the one page, the note's lead, the first length at which the count alone is printed] (measured:
  // mixed from 122, all-base from 218, N = 1 mixed from 150; main d4295f6 gave one-row pages from there).
  const cases: Array<['mixed' | 'allbase' | 'n1', number, string, number]> = [['mixed', 10, N8, 122], ['allbase', 9, N8, 218], ['n1', 2, N1, 150]];
  for (const [kind, rows, lead, from] of cases) {
    for (const L of [100, 122, 150, 220, 320, 400]) {
      const s = shape(kind, L);
      const r = await render(s);
      const label = `${kind} ${L}`;
      assert.deepEqual([r.pages, r.rows], [1, [rows]], label);
      const f = r.foots[0]!;
      assert.ok(f.includes(CAVEAT), label);
      if (L >= from) {
        // The note's own sentence with its list left out: the count N kept, no name.
        assert.ok(f.endsWith(`${lead}.`) || f.includes(`${lead}. `), `${label}: ${f}`);
        assert.ok(!f.includes(`${lead}:`) && !f.includes('Sample Zelkova'), label);
      } else assert.ok(f.includes(`${lead}: Sample Zelkova`), `${label}: ${f}`);
      // Every base-XIRR row stays identified: marked b in a mixed scope, the source sentence in an all-base one.
      const zrow = r.slides[0]!.tables.flatMap((t) => t.rows).find((x) => x.cells[0]!.text.startsWith('Sample Zelkova'))!;
      if (kind === 'allbase') assert.ok(f.includes('XIRR: as given in the portfolio file.'), label);
      else assert.ok(zrow.cells[3]!.text.endsWith('b'), `${label}: ${zrow.cells[3]!.text}`); // W-186: XIRR is the fourth column
    }
  }
  // The count-only form is the full note's own words up to the colon (the screen's note, the workbook's cell unchanged).
  const names = ['Sample A Fund', 'Sample B Fund'];
  assert.equal(holdingsWithoutFlowsText(names, 1, { deck: true, countOnly: true }), holdingsWithoutFlowsText(names, 2, { deck: true }).replace(/: .*$/, '.'));
  assert.equal(holdingsWithoutFlowsText(['Sample A Fund'], 1, { deck: true, countOnly: true }), `${N1}.`);
});

test('(6) no decision or parity id on the slide or its slide notes; nor on the screen; each sentence still whole', async () => {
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
  const text = [...r.foots, ...r.notes, ...r.slides.flatMap((x) => x.shapes.map((o) => o.text ?? ''))].join(' ');
  assert.deepEqual(text.match(IDS), null, 'no id on the slide');
  assert.ok(text.includes('Contributors: No line contributes positively, so no line is called a contributor.'));
  // Each note's deck form, pasted: the sentence without the id, whole.
  const deck = new Map(s.notes.map((n) => [n.id, deckNoteText(n)]));
  assert.equal(deck.get('reconcile-d13'), 'No reconcile rule is set yet, so the flows are taken as reconciled.');
  assert.equal(deck.get('irr-only-clients'), '1 client has flows in the transactions file and no holding in the base file, and is left out of every figure: Sample Client B (2 flows).');
  assert.equal(deck.get('redeemed'), '1 instrument has flows and no current holding; it stays in the since-inception figures: Sample Redeemed Fund (Sample Client A).');
  assert.match(deck.get('unassigned')!, /^Flows without a distributor: 2 fund flows over 1 instrument, .*, reported on their own line and never spread across distributors\.$/);
  assert.equal(deck.get(D11), `4 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${[0, 1, 2, 3].map((i) => nm(i, false)).join(', ')}.`);
  // W-115c re-pin (D126 (3), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the
  // reconcile note is not printed on a deck; every other note is, in its deck form.
  for (const [id, t] of deck) if (!id.startsWith('missing-') && id !== 'reconcile-d13') assert.ok(text.includes(t), `${id} printed in its deck form`);
  assert.ok(!text.includes('reconcile rule') && !printedOnDeck(s.notes.find((n) => n.id === 'reconcile-d13')!, s), 'the reconcile note is not on the slide');
  assert.deepEqual(faultLines(packageFaults(readPackage(r.bytes))), [], 'AC-20 package checks');
});
